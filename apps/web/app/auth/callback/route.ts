import { NextResponse, type NextRequest } from "next/server";
import { resolveDefaultLandingPath } from "@/lib/auth";
import { recordActivityNotification } from "@/lib/notifications";
import { OWNER_ADMIN_EMAIL, parseUserPreferences } from "@/lib/settings";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDefaultBrandSlug, getSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { UserPreferences, UserRole } from "@/types/database";

function sameOriginRedirect(request: NextRequest, pathAndQuery: string) {
  const url = request.nextUrl.clone();
  const [pathname, search = ""] = pathAndQuery.split("?");
  url.pathname = pathname || "/";
  url.search = search ? `?${search}` : "";
  return NextResponse.redirect(url);
}

function isAllowedAgencyEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  const explicitEmails = (process.env.AGENCY_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (explicitEmails.includes(normalized)) return true;

  const allowedDomain = (process.env.AGENCY_ALLOWED_DOMAIN ?? "")
    .trim()
    .toLowerCase();
  if (allowedDomain && normalized.endsWith(`@${allowedDomain}`)) {
    return true;
  }
  return false;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const requestedNext = request.nextUrl.searchParams.get("next") ?? "";
  const requestedBrandSlug =
    request.nextUrl.searchParams.get("brand")?.trim() ?? "";
  const defaultSlug = getDefaultBrandSlug();

  const { isConfigured } = getSupabaseEnv();
  if (!isConfigured) {
    return sameOriginRedirect(request, "/login");
  }

  if (!code) {
    return sameOriginRedirect(
      request,
      "/login?error=Missing%20OAuth%20authorization%20code",
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    return sameOriginRedirect(
      request,
      `/login?error=${encodeURIComponent(error?.message ?? "Google sign-in failed.")}`,
    );
  }

  const user = data.user;
  const email = user.email ?? "";
  const normalizedEmail = email.trim().toLowerCase();
  const fullName =
    (user.user_metadata?.full_name as string | undefined) ??
    (user.user_metadata?.name as string | undefined) ??
    null;

  let { data: profile } = await supabase
    .from("profiles")
    .select("role, brand_id, preferences")
    .eq("id", user.id)
    .maybeSingle<{
      role: UserRole;
      brand_id: string | null;
      preferences?: Partial<UserPreferences>;
    }>();

  const admin = createAdminClient();

  // Guarantee bootstrap Super Admin for the owner account
  if (normalizedEmail === OWNER_ADMIN_EMAIL && admin) {
    if (!profile || profile.role !== "agency_admin") {
      await admin.from("profiles").upsert({
        id: user.id,
        email,
        full_name: fullName,
        role: "agency_admin",
        brand_id: null,
      });
      profile = {
        role: "agency_admin",
        brand_id: null,
        preferences: profile?.preferences,
      };
    }
  }

  // Check brand_invites for invited internal or external client users
  if (admin && normalizedEmail) {
    const { data: invites } = await admin
      .from("brand_invites")
      .select("id, brand_id, assigned_role, accepted_at")
      .ilike("email", normalizedEmail)
      .order("created_at", { ascending: false })
      .returns<
        Array<{
          id: string;
          brand_id: string;
          assigned_role: UserRole;
          accepted_at: string | null;
        }>
      >();

    let matchedInvite = invites?.[0] ?? null;
    if (invites && invites.length > 0 && requestedBrandSlug) {
      const { data: targetBrand } = await admin
        .from("brands")
        .select("id")
        .eq("slug", requestedBrandSlug)
        .maybeSingle<{ id: string }>();
      if (targetBrand) {
        matchedInvite =
          invites.find((inv) => inv.brand_id === targetBrand.id) ??
          matchedInvite;
      }
    }

    if (matchedInvite) {
      if (!profile) {
        const assignedBrandId =
          matchedInvite.assigned_role === "client"
            ? matchedInvite.brand_id
            : null;
        await admin.from("profiles").upsert({
          id: user.id,
          email,
          full_name: fullName,
          role: matchedInvite.assigned_role,
          brand_id: assignedBrandId,
        });
        profile = {
          role: matchedInvite.assigned_role,
          brand_id: assignedBrandId,
        };
      }

      if (!matchedInvite.accepted_at) {
        await admin
          .from("brand_invites")
          .update({ accepted_at: new Date().toISOString() })
          .eq("id", matchedInvite.id);
      }
    }
  }

  // Fallback provisioning if still missing profile
  if (!profile) {
    if (!admin) {
      return sameOriginRedirect(request, "/login?error=missing_profile");
    }

    const agencyMatch = email ? isAllowedAgencyEmail(email) : false;

    if (agencyMatch) {
      await admin.from("profiles").upsert({
        id: user.id,
        email,
        full_name: fullName,
        role: "agency_member",
        brand_id: null,
      });
      profile = { role: "agency_member", brand_id: null };
    } else if (requestedBrandSlug) {
      const { data: requestedBrand } = await admin
        .from("brands")
        .select("id, link_access_mode")
        .eq("slug", requestedBrandSlug)
        .maybeSingle<{ id: string; link_access_mode: string }>();

      if (requestedBrand?.link_access_mode === "anyone_with_link") {
        await admin.from("profiles").upsert({
          id: user.id,
          email,
          full_name: fullName,
          role: "client",
          brand_id: requestedBrand.id,
        });
        profile = { role: "client", brand_id: requestedBrand.id };
      } else {
        return sameOriginRedirect(
          request,
          `/b/${encodeURIComponent(requestedBrandSlug)}?access=denied`,
        );
      }
    } else {
      return sameOriginRedirect(request, "/login?error=access_restricted");
    }
  }

  await recordActivityNotification({
    brandId: profile.brand_id,
    actorId: user.id,
    actorEmail: email || null,
    eventType: "google_login",
    title: `Google Sign-In: ${fullName || email || "User"}`,
    description: `Signed in via Google (${profile.role.replace("_", " ")}).`,
    metadata: { role: profile.role },
  });

  const userPrefs = parseUserPreferences(profile.preferences);

  if (profile.role === "agency_admin" || profile.role === "agency_member") {
    let target = "/home";
    if (
      requestedNext.startsWith("/") &&
      !requestedNext.startsWith("/login") &&
      !requestedNext.startsWith("/b/")
    ) {
      target = requestedNext;
    } else if (requestedBrandSlug) {
      target = `/${requestedBrandSlug}/tracker`;
    } else {
      const lastBrandSlug = request.cookies.get("tathouse_last_brand")?.value;
      target = await resolveDefaultLandingPath(
        {
          userId: user.id,
          email,
          profile: {
            ...profile,
            id: user.id,
            email,
            full_name: fullName,
            created_at: "",
            updated_at: "",
          },
          homeBrand: null,
        },
        { lastBrandSlug, isFreshLogin: true },
      );
    }

    const res = sameOriginRedirect(request, target);
    res.cookies.set("tathouse_theme", userPrefs.theme, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
    return res;
  }

  if (profile.role === "client" && profile.brand_id) {
    const { data: brand } = await supabase
      .from("brands")
      .select("slug")
      .eq("id", profile.brand_id)
      .maybeSingle<{ slug: string }>();

    const brandSlug = brand?.slug ?? defaultSlug;
    const target = requestedNext.startsWith(`/portal/${brandSlug}`)
      ? requestedNext
      : `/portal/${brandSlug}/scripts`;
    const res = sameOriginRedirect(request, target);
    res.cookies.set("tathouse_theme", userPrefs.theme, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
    return res;
  }

  return sameOriginRedirect(request, `/portal/${defaultSlug}/scripts`);
}
