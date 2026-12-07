import { cache } from "react";
import { redirect } from "next/navigation";
import { getAllBrandsCached, parseUserPreferences } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { getDefaultBrandSlug, getSupabaseEnv } from "@/lib/supabase/env";
import type { Brand, Profile } from "@/types/database";

export interface SessionContext {
  userId: string;
  email: string;
  profile: Profile | null;
  homeBrand: Brand | null;
}

export function isAgencyRole(role: Profile["role"] | undefined): boolean {
  return role === "agency_admin" || role === "agency_member";
}

export const getSessionContext = cache(
  async (): Promise<SessionContext | null> => {
    const { isConfigured } = getSupabaseEnv();
    if (!isConfigured) {
      return null;
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return null;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle<Profile>();

    let homeBrand: Brand | null = null;
    if (profile?.brand_id) {
      const { data: brand } = await supabase
        .from("brands")
        .select("*")
        .eq("id", profile.brand_id)
        .maybeSingle<Brand>();
      homeBrand = brand ?? null;
    }

    return {
      userId: user.id,
      email: user.email ?? profile?.email ?? "",
      profile: profile ?? null,
      homeBrand,
    };
  },
);

export async function resolveDefaultLandingPath(
  context: SessionContext,
  options?: { lastBrandSlug?: string | null; isFreshLogin?: boolean },
): Promise<string> {
  if (!context.profile) {
    return "/login?error=missing_profile";
  }

  if (isAgencyRole(context.profile.role)) {
    const prefs = parseUserPreferences(context.profile.preferences);
    const lastSlug = options?.lastBrandSlug?.trim();

    if (lastSlug && (!options?.isFreshLogin || prefs.default_landing === "resume_last")) {
      const brands = await getAllBrandsCached();
      if (brands.some((b) => b.slug === lastSlug)) {
        return `/${lastSlug}/tracker`;
      }
    }

    return "/home";
  }

  if (context.profile.role === "client") {
    if (context.homeBrand?.slug) {
      return `/portal/${context.homeBrand.slug}/scripts`;
    }
    return "/login?error=missing_brand";
  }

  return "/login";
}

export async function requireInternalSession(): Promise<{
  context: SessionContext;
  allBrands: Brand[];
}> {
  const context = await getSessionContext();
  if (!context) {
    redirect("/login?mode=internal&next=/home");
  }

  if (!context.profile) {
    redirect("/login?error=missing_profile");
  }

  if (!isAgencyRole(context.profile.role)) {
    if (context.homeBrand?.slug) {
      redirect(`/portal/${context.homeBrand.slug}/scripts`);
    }
    redirect("/login?error=missing_brand");
  }

  let allBrands = await getAllBrandsCached();
  if (allBrands.length === 0) {
    const supabase = await createClient();
    const { data: brands } = await supabase
      .from("brands")
      .select("*")
      .order("name", { ascending: true })
      .returns<Brand[]>();
    allBrands = brands ?? [];
  }

  return { context, allBrands };
}

export async function requireAgencyAccess(brandSlug: string): Promise<{
  context: SessionContext;
  brand: Brand;
  allBrands: Brand[];
}> {
  const context = await getSessionContext();
  if (!context) {
    redirect(`/login?mode=internal&next=${encodeURIComponent(`/${brandSlug}/tracker`)}`);
  }

  if (!context.profile) {
    redirect("/login?error=missing_profile");
  }

  if (!isAgencyRole(context.profile.role)) {
    if (context.homeBrand?.slug) {
      redirect(`/portal/${context.homeBrand.slug}/scripts`);
    }
    redirect("/login?error=missing_brand");
  }

  let allBrands = await getAllBrandsCached();
  if (allBrands.length === 0) {
    const supabase = await createClient();
    const { data: brands } = await supabase
      .from("brands")
      .select("*")
      .order("name", { ascending: true })
      .returns<Brand[]>();
    allBrands = brands ?? [];
  }

  let activeBrand = allBrands.find((b) => b.slug === brandSlug) ?? null;
  if (!activeBrand) {
    const supabase = await createClient();
    const { data: freshBrand } = await supabase
      .from("brands")
      .select("*")
      .eq("slug", brandSlug)
      .maybeSingle<Brand>();
    if (freshBrand) {
      activeBrand = freshBrand;
      allBrands = [...allBrands, freshBrand].sort((a, b) =>
        a.name.localeCompare(b.name),
      );
    }
  }

  if (!activeBrand) {
    redirect("/home");
  }

  return {
    context,
    brand: activeBrand,
    allBrands,
  };
}

export async function requireClientPortalAccess(brandSlug: string): Promise<{
  context: SessionContext;
  brand: Brand;
  isAgencyPreview: boolean;
}> {
  const context = await getSessionContext();
  if (!context) {
    const hasBetaClient = Boolean(
      process.env.BETA_CLIENT_EMAIL?.trim() &&
        process.env.BETA_CLIENT_PASSWORD?.trim(),
    );
    if (hasBetaClient && brandSlug === getDefaultBrandSlug()) {
      redirect(
        `/api/auth/client-entry?next=${encodeURIComponent(`/portal/${brandSlug}/scripts`)}`,
      );
    }
    redirect("/login");
  }

  if (!context.profile) {
    redirect("/login?error=missing_profile");
  }

  const supabase = await createClient();
  const { data: requestedBrand } = await supabase
    .from("brands")
    .select("*")
    .eq("slug", brandSlug)
    .maybeSingle<Brand>();

  if (isAgencyRole(context.profile.role)) {
    if (!requestedBrand) {
      redirect(`/${getDefaultBrandSlug()}/tracker`);
    }
    return {
      context,
      brand: requestedBrand,
      isAgencyPreview: true,
    };
  }

  // Strict multi-tenant isolation for client users: must match profile.brand_id.
  if (!context.profile.brand_id || !context.homeBrand) {
    redirect("/login?error=missing_brand");
  }

  if (!requestedBrand || requestedBrand.id !== context.profile.brand_id) {
    redirect(`/portal/${context.homeBrand.slug}/scripts`);
  }

  return {
    context,
    brand: context.homeBrand,
    isAgencyPreview: false,
  };
}
