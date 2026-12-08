import { ContentLibraryView } from "@/components/content-library-view";
import { requireClientPortalAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ContentItem } from "@/types/database";

export const dynamic = "force-dynamic";

interface ClientLibraryPageProps {
  params: Promise<{ brandSlug: string }>;
}

export default async function ClientLibraryPage({
  params,
}: ClientLibraryPageProps) {
  const { brandSlug } = await params;
  const { brand } = await requireClientPortalAccess(brandSlug);
  const supabase = await createClient();

  // Strictly isolated by brand_id and hiding status = 'idea'.
  const { data: items } = await supabase
    .from("content_items")
    .select("*")
    .eq("brand_id", brand.id)
    .neq("status", "idea")
    .order("scheduled_date", { ascending: false, nullsFirst: false })
    .order("updated_at", { ascending: false })
    .returns<ContentItem[]>();

  return (
    <ContentLibraryView
      brandSlug={brand.slug}
      brandName={brand.name}
      items={items ?? []}
      isInternal={false}
      brandSettings={brand.settings}
    />
  );
}
