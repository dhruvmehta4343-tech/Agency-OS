import { ContentLibraryView } from "@/components/content-library-view";
import { requireAgencyAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ContentItem } from "@/types/database";

export const dynamic = "force-dynamic";

interface InternalLibraryPageProps {
  params: Promise<{ brandSlug: string }>;
}

export default async function InternalLibraryPage({
  params,
}: InternalLibraryPageProps) {
  const { brandSlug } = await params;
  const { brand } = await requireAgencyAccess(brandSlug);
  const supabase = await createClient();

  const [{ data: items }, { data: googleIntegration }] = await Promise.all([
    supabase
      .from("content_items")
      .select("*")
      .eq("brand_id", brand.id)
      .order("scheduled_date", { ascending: false, nullsFirst: false })
      .order("updated_at", { ascending: false })
      .returns<ContentItem[]>(),
    supabase
      .from("brand_integrations")
      .select("status")
      .eq("brand_id", brand.id)
      .eq("provider", "google_workspace")
      .maybeSingle<{ status: string }>(),
  ]);

  return (
    <ContentLibraryView
      brandSlug={brand.slug}
      brandName={brand.name}
      items={items ?? []}
      isInternal
      googleConnected={googleIntegration?.status === "connected"}
      brandSettings={brand.settings}
    />
  );
}
