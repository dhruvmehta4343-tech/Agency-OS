import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDefaultBrandSlug, getSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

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
  const fullName =
    (user.user_metadata?.full_name as string | undefined) ??
    (user.user_metadata?.name as string | undefined) ??
    null;

  let { data: profile } = await supabase
    .from("profiles")
    .select("role, brand_id")
    .eq("id", user.id)
    .maybeSingle<{ role: string; brand_id: string | null }>();

  // Auto-provision Google OAuth user safely when admin client is configured
  if (!profile) {
    const admin = createAdminClient();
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
    } else {
      const { data: defaultBrand } = await admin
        .from("brands")
        .select("id")
        .eq("slug", defaultSlug)
        .maybeSingle<{ id: string }>();

      if (!defaultBrand) {
        return sameOriginRedirect(request, "/login?error=brand_not_found");
      }

      await admin.from("profiles").upsert({
        id: user.id,
        email,
        full_name: fullName,
        role: "client",
        brand_id: defaultBrand.id,
      });
      profile = { role: "client", brand_id: defaultBrand.id };
    }
  }

  if (profile.role === "agency_admin" || profile.role === "agency_member") {
    const target =
      requestedNext.startsWith("/") && !requestedNext.startsWith("/login")
        ? requestedNext
        : `/${defaultSlug}/tracker`;
    return sameOriginRedirect(request, target);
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
    return sameOriginRedirect(request, target);
  }

  return sameOriginRedirect(request, `/portal/${defaultSlug}/scripts`);
}
