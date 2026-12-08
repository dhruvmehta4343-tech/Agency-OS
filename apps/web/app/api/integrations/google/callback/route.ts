import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getSessionContext, isAgencyRole } from "@/lib/auth";
import {
  exchangeGoogleWorkspaceCode,
  setupPlatformDriveHierarchy,
} from "@/lib/integrations/google-workspace";
import { recordActivityNotification } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const context = await getSessionContext();
  if (!context || !context.profile || !isAgencyRole(context.profile.role)) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = "?mode=internal";
    return NextResponse.redirect(login);
  }

  const code = request.nextUrl.searchParams.get("code");
  const rawState = request.nextUrl.searchParams.get("state") ?? "";
  const cookieNonce = request.cookies.get("google_oauth_nonce")?.value ?? "";
  let brandSlug = "better-nutrition";
  let stateNonce = "";
  try {
    const parsed = JSON.parse(
      Buffer.from(rawState, "base64url").toString("utf-8"),
    ) as { brandSlug?: string; nonce?: string };
    if (parsed.brandSlug && /^[a-z0-9-]+$/i.test(parsed.brandSlug)) {
      brandSlug = parsed.brandSlug;
    }
    if (typeof parsed.nonce === "string") {
      stateNonce = parsed.nonce;
    }
  } catch {
    // Fallback leaves stateNonce blank -> rejected below
  }

  const dest = request.nextUrl.clone();
  dest.pathname = `/${brandSlug}/settings`;

  const clearNonceCookie = (res: NextResponse) => {
    res.cookies.set("google_oauth_nonce", "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/api/integrations/google/callback",
      maxAge: 0,
    });
    return res;
  };

  const nonceMatches =
    cookieNonce.length >= 16 &&
    stateNonce.length === cookieNonce.length &&
    crypto.timingSafeEqual(
      Buffer.from(cookieNonce),
      Buffer.from(stateNonce),
    );

  if (!nonceMatches) {
    dest.search =
      "?tab=integrations&error=Invalid%20or%20expired%20Google%20OAuth%20state.%20Please%20try%20again.";
    return clearNonceCookie(NextResponse.redirect(dest));
  }

  if (!code) {
    dest.search = "?tab=integrations&error=Google%20authorization%20cancelled";
    return clearNonceCookie(NextResponse.redirect(dest));
  }

  try {
    const origin =
      process.env.NEXT_PUBLIC_APP_URL?.trim() || request.nextUrl.origin;
    const tokens = await exchangeGoogleWorkspaceCode({
      code,
      redirectUri: `${origin}/api/integrations/google/callback`,
    });

    const supabase = await createClient();
    const { data: brand } = await supabase
      .from("brands")
      .select("id, name")
      .eq("slug", brandSlug)
      .maybeSingle<{ id: string; name: string }>();

    if (!brand) {
      dest.search = "?error=Brand%20not%20found";
      return NextResponse.redirect(dest);
    }

    const { data: existing } = await supabase
      .from("brand_integrations")
      .select("config, tokens")
      .eq("brand_id", brand.id)
      .eq("provider", "google_workspace")
      .maybeSingle<{
        config: Record<string, unknown>;
        tokens: Record<string, unknown>;
      }>();

    await supabase.from("brand_integrations").upsert(
      {
        brand_id: brand.id,
        provider: "google_workspace",
        status: "connected",
        config: {
          calendar_id: "primary",
          auto_sync_calendar: true,
          auto_email_reports: true,
          ...(existing?.config ?? {}),
        },
        tokens: {
          ...(existing?.tokens ?? {}),
          ...tokens,
          refresh_token:
            tokens.refresh_token ?? existing?.tokens?.refresh_token ?? null,
        },
        last_synced_at: new Date().toISOString(),
        last_error: null,
        updated_by: context.userId,
      },
      { onConflict: "brand_id,provider" },
    );

    await setupPlatformDriveHierarchy({
      brandId: brand.id,
      brandName: brand.name,
    }).catch(() => null);

    await recordActivityNotification({
      brandId: brand.id,
      actorId: context.userId,
      actorEmail: context.email,
      eventType: "integration_updated",
      title: `Connected Google Workspace for ${brand.name}`,
      description: `Synced Calendar, Gmail alerts, and TAThouse / ${brand.name} Drive folder.`,
      metadata: { brandSlug, provider: "google_workspace" },
    });

    dest.search = "?tab=integrations&connected=google";
    return clearNonceCookie(NextResponse.redirect(dest));
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Google Workspace connection failed.";
    dest.search = `?tab=integrations&error=${encodeURIComponent(msg)}`;
    return clearNonceCookie(NextResponse.redirect(dest));
  }
}
