import { InternalReportsView } from "@/components/internal-reports-view";
import { requireAgencyAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Report } from "@/types/database";

export const dynamic = "force-dynamic";

interface ReportsPageProps {
  params: Promise<{ brandSlug: string }>;
}

export default async function InternalReportsPage({
  params,
}: ReportsPageProps) {
  const { brandSlug } = await params;
  const { brand } = await requireAgencyAccess(brandSlug);
  const supabase = await createClient();

  const { data: reports } = await supabase
    .from("reports")
    .select("*")
    .eq("brand_id", brand.id)
    .order("created_at", { ascending: false })
    .returns<Report[]>();

  return (
    <InternalReportsView
      brandSlug={brand.slug}
      brandName={brand.name}
      reports={reports ?? []}
    />
  );
}
