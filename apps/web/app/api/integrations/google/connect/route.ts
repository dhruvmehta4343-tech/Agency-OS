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

  const brandSlug =
    request.nextUrl.searchParams.get("brandSlug")?.trim() || "better-nutrition";

  const { isConfigured } = getGoogleOAuthConfig();
  if (!isConfigured) {
    const dest = request.nextUrl.clone();
    dest.pathname = `/${brandSlug}/integrations`;
    dest.search = `?error=${encodeURIComponent("Configure GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET in apps/web/.env.local first.")}`;
    return NextResponse.redirect(dest);
  }

  const authUrl = buildGoogleWorkspaceAuthUrl({
    origin: request.nextUrl.origin,
    brandSlug,
    stateNonce: context.userId.slice(0, 12),
  });
  return NextResponse.redirect(authUrl);
}
