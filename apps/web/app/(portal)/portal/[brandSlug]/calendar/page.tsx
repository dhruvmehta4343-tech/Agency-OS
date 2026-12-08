import { InternalCalendarView } from "@/components/internal-calendar-view";
import { requireClientPortalAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ContentItem } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function ClientPortalCalendarPage({
  params,
}: {
  params: Promise<{ brandSlug: string }>;
}) {
  const { brandSlug } = await params;
  const { brand } = await requireClientPortalAccess(brandSlug);
  const supabase = await createClient();

  const { data: items } = await supabase
    .from("content_items")
    .select("*")
    .eq("brand_id", brand.id)
    .neq("status", "idea")
    .order("scheduled_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .returns<ContentItem[]>();

  return (
    <InternalCalendarView
      brandSlug={brand.slug}
      brandName={brand.name}
      items={items ?? []}
      readOnly
    />
  );
}
