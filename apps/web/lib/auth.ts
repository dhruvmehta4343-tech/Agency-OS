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

    // profiles.brand_id is a FK to brands, so PostgREST can embed the home brand in
    // the same request. Two sequential round-trips here cost ~600ms of Supabase RTT
    // on every portal render.
    const { data: row } = await supabase
      .from("profiles")
      .select("*, brands ( * )")
      .eq("id", user.id)
      .maybeSingle<Profile & { brands: Brand | null }>();

    let profile: Profile | null = null;
    let homeBrand: Brand | null = null;
    if (row) {
      const { brands, ...rest } = row;
      profile = rest;
      homeBrand = brands;
    }

    return {
      userId: user.id,
      email: user.email ?? profile?.email ?? "",
      profile,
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

export const requireClientPortalAccess = cache(
  async (brandSlug: string): Promise<{
    context: SessionContext;
    brand: Brand;
    isAgencyPreview: boolean;
  }> => {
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

    if (!isAgencyRole(context.profile.role)) {
      // Strict multi-tenant isolation for client users. brands.slug is UNIQUE and
      // homeBrand was already loaded from profile.brand_id, so a slug that is not
      // the home brand's belongs to another tenant (or does not exist) — both mean
      // the same redirect the extra lookup would have produced, without the round-trip.
      if (!context.profile.brand_id || !context.homeBrand) {
        redirect("/login?error=missing_brand");
      }

      if (brandSlug !== context.homeBrand.slug) {
        redirect(`/portal/${context.homeBrand.slug}/scripts`);
      }

      return {
        context,
        brand: context.homeBrand,
        isAgencyPreview: false,
      };
    }

    const supabase = await createClient();
    const { data: requestedBrand } = await supabase
      .from("brands")
      .select("*")
      .eq("slug", brandSlug)
      .maybeSingle<Brand>();

    if (!requestedBrand) {
      redirect(`/${getDefaultBrandSlug()}/tracker`);
    }

    return {
      context,
      brand: requestedBrand,
      isAgencyPreview: true,
    };
  },
);
