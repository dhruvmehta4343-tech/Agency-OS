import { ReportCard } from "@/components/report-viewer";
import { requireClientPortalAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Report } from "@/types/database";

export const dynamic = "force-dynamic";

interface ClientReportsPageProps {
  params: Promise<{ brandSlug: string }>;
}

export default async function ClientReportsPage({
  params,
}: ClientReportsPageProps) {
  const { brandSlug } = await params;
  const { brand } = await requireClientPortalAccess(brandSlug);
  const supabase = await createClient();

  const { data: reports } = await supabase
    .from("reports")
    .select("*")
    .eq("brand_id", brand.id)
    .eq("is_client_visible", true)
    .order("created_at", { ascending: false })
    .returns<Report[]>();

  const visibleReports = reports ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          {brand.name} — Performance & Research Reports
        </h1>
        <p className="text-sm text-slate-600">
          Weekly social analytics, audience research summaries, and campaign
          insights prepared for {brand.name}.
        </p>
      </div>

      {visibleReports.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-sm font-medium text-slate-800">
            No client reports shared yet.
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Weekly performance and research digests will appear here once
            published.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleReports.map((report) => (
            <ReportCard key={report.id} report={report} />
          ))}
        </div>
      )}
    </div>
  );
}
