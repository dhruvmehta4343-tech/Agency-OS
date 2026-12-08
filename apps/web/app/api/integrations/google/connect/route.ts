import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getSessionContext, isAgencyRole } from "@/lib/auth";
import {
  buildGoogleWorkspaceAuthUrl,
  getGoogleOAuthConfig,
} from "@/lib/integrations/google-workspace";

export async function GET(request: NextRequest) {
  const context = await getSessionContext();
  if (!context) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!context.profile || !isAgencyRole(context.profile.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const rawSlug =
    request.nextUrl.searchParams.get("brandSlug")?.trim() || "better-nutrition";
  const brandSlug = /^[a-z0-9-]+$/i.test(rawSlug)
    ? rawSlug
    : "better-nutrition";

  const { isConfigured } = getGoogleOAuthConfig();
  if (!isConfigured) {
    const dest = request.nextUrl.clone();
    dest.pathname = `/${brandSlug}/integrations`;
    dest.search = `?error=${encodeURIComponent("Configure GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET in apps/web/.env.local first.")}`;
    return NextResponse.redirect(dest);
  }

  const nonce = crypto.randomBytes(24).toString("base64url");
  const origin =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || request.nextUrl.origin;

  const authUrl = buildGoogleWorkspaceAuthUrl({
    origin,
    brandSlug,
    stateNonce: nonce,
  });

  const response = NextResponse.redirect(authUrl);
  response.cookies.set("google_oauth_nonce", nonce, {
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https://"),
    path: "/api/integrations/google/callback",
    maxAge: 600,
  });
  return response;
}
