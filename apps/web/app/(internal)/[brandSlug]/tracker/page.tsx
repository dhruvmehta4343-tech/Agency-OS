import { InternalTrackerBoard } from "@/components/internal-tracker-board";
import { requireAgencyAccess } from "@/lib/auth";
import { parseBrandAISettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import type { ContentItem } from "@/types/database";

export const dynamic = "force-dynamic";

interface TrackerPageProps {
  params: Promise<{ brandSlug: string }>;
}

export default async function InternalTrackerPage({
  params,
}: TrackerPageProps) {
  const { brandSlug } = await params;
  const { brand } = await requireAgencyAccess(brandSlug);
  const supabase = await createClient();

  const { data: items } = await supabase
    .from("content_items")
    .select("*")
    .eq("brand_id", brand.id)
    .order("updated_at", { ascending: false })
    .returns<ContentItem[]>();

  return (
    <InternalTrackerBoard
      brandId={brand.id}
      brandSlug={brand.slug}
      brandName={brand.name}
      brandSettings={brand.settings}
      aiEnabled={parseBrandAISettings(brand.settings).ai_enabled}
      items={items ?? []}
    />
  );
}
