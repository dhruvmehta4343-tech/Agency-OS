import { InternalCalendarView } from "@/components/internal-calendar-view";
import { requireAgencyAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ContentItem } from "@/types/database";

export const dynamic = "force-dynamic";

interface CalendarPageProps {
  params: Promise<{ brandSlug: string }>;
}

export default async function InternalCalendarPage({
  params,
}: CalendarPageProps) {
  const { brandSlug } = await params;
  const { brand } = await requireAgencyAccess(brandSlug);
  const supabase = await createClient();

  const { data: items } = await supabase
    .from("content_items")
    .select("*")
    .eq("brand_id", brand.id)
    .order("scheduled_date", { ascending: true, nullsFirst: false })
    .returns<ContentItem[]>();

  return (
    <InternalCalendarView
      brandSlug={brand.slug}
      brandName={brand.name}
      items={items ?? []}
    />
  );
}
