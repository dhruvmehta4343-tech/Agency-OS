import { IntegrationsConsole } from "@/components/integrations-console";
import { requireAgencyAccess } from "@/lib/auth";
import { getGoogleOAuthConfig } from "@/lib/integrations/google-workspace";
import { createClient } from "@/lib/supabase/server";
import type { BrandIntegration } from "@/types/database";

export const dynamic = "force-dynamic";

interface IntegrationsPageProps {
  params: Promise<{ brandSlug: string }>;
  searchParams: Promise<{ connected?: string; error?: string }>;
}

export default async function BrandIntegrationsPage({
  params,
  searchParams,
}: IntegrationsPageProps) {
  const [{ brandSlug }, query] = await Promise.all([params, searchParams]);
  const { brand } = await requireAgencyAccess(brandSlug);
  const supabase = await createClient();

  const { data: rows } = await supabase
    .from("brand_integrations")
    .select("*")
    .eq("brand_id", brand.id)
    .returns<BrandIntegration[]>();

  const safeRows = (rows ?? []).map((row) => ({
    ...row,
    // Strip raw OAuth/access tokens before serializing into Client Component props
    tokens: {},
  }));

  const googleIntegration =
    safeRows.find((r) => r.provider === "google_workspace") ?? null;
  const metaIntegration = safeRows.find((r) => r.provider === "meta") ?? null;

  const { isConfigured } = getGoogleOAuthConfig();

  return (
    <IntegrationsConsole
      brandSlug={brand.slug}
      brandName={brand.name}
      googleOAuthConfigured={isConfigured}
      googleIntegration={googleIntegration}
      metaIntegration={metaIntegration}
      flashMessage={
        query.connected === "google"
          ? "Google Workspace connected successfully."
          : null
      }
      flashError={query.error ?? null}
    />
  );
}
