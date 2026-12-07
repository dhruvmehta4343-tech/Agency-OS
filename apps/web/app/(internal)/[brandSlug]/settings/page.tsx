import { SettingsHub } from "@/components/settings-hub";
import { requireAgencyAccess } from "@/lib/auth";
import { getGoogleOAuthConfig } from "@/lib/integrations/google-workspace";
import { getPlatformSettingsCached } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import type { BrandIntegration } from "@/types/database";

export const dynamic = "force-dynamic";

interface BrandSettingsPageProps {
  params: Promise<{ brandSlug: string }>;
  searchParams: Promise<{
    tab?: string;
    connected?: string;
    error?: string;
  }>;
}

export default async function BrandSettingsPage({
  params,
  searchParams,
}: BrandSettingsPageProps) {
  const { brandSlug } = await params;
  const { tab, connected, error } = await searchParams;
  const [{ context, brand, allBrands }, platformSettings] = await Promise.all([
    requireAgencyAccess(brandSlug),
    getPlatformSettingsCached(),
  ]);

  const supabase = await createClient();
  const { data: integrations } = await supabase
    .from("brand_integrations")
    .select("*")
    .eq("brand_id", brand.id)
    .returns<BrandIntegration[]>();

  const googleIntegration =
    integrations?.find((i) => i.provider === "google_workspace") ?? null;
  const metaIntegration =
    integrations?.find((i) => i.provider === "meta") ?? null;
  const { isConfigured: googleOAuthConfigured } = getGoogleOAuthConfig();

  const flashMessage =
    connected === "google"
      ? "Google Workspace connected! TAThouse Drive folders & Calendar sync are ready."
      : null;

  return (
    <SettingsHub
      mode="brand_internal"
      initialTab={connected === "google" ? "integrations" : tab}
      userRole={context.profile!.role}
      userEmail={context.email}
      initialPreferences={context.profile?.preferences}
      brand={brand}
      allBrands={allBrands}
      platformSettings={platformSettings}
      googleOAuthConfigured={googleOAuthConfigured}
      googleIntegration={googleIntegration}
      metaIntegration={metaIntegration}
      flashMessage={flashMessage}
      flashError={error ?? null}
    />
  );
}
