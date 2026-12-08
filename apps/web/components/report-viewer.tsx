import { Calendar, Eye, EyeOff } from "lucide-react";
import { TAThouseLogo } from "@/components/tathouse-logo";
import { REPORT_TYPE_LABELS } from "@/lib/constants";
import type { Report } from "@/types/database";

interface ReportCardProps {
  report: Report;
  showVisibilityBadge?: boolean;
  visibilityAction?: React.ReactNode;
}

export function ReportCard({
  report,
  showVisibilityBadge = false,
  visibilityAction,
}: ReportCardProps) {
  const metricsEntries = Object.entries(report.metrics ?? {});

  return (
    <article className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="border-b border-slate-100 px-4 sm:px-6 py-4 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-xs font-medium text-emerald-800">
              {REPORT_TYPE_LABELS[report.report_type]}
            </span>
            {showVisibilityBadge && (
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${
                  report.is_client_visible
                    ? "bg-sky-50 border-sky-200 text-sky-800"
                    : "bg-slate-100 border-slate-200 text-slate-600"
                }`}
              >
                {report.is_client_visible ? (
                  <>
                    <Eye className="h-3 w-3" /> Client Visible
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3 w-3" /> Internal Only
                  </>
                )}
              </span>
            )}
            {(report.period_start || report.period_end) && (
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <Calendar className="h-3.5 w-3.5" />
                {report.period_start ?? "—"} to {report.period_end ?? "—"}
              </span>
            )}
          </div>
          <h3 className="text-lg font-semibold text-slate-900">
            {report.title}
          </h3>
          {report.summary && (
            <p className="text-sm text-slate-600">{report.summary}</p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {visibilityAction && <div>{visibilityAction}</div>}
          <span
            title="Prepared by TAThouse"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600"
          >
            <TAThouseLogo variant="adaptive" size="xs" />
            <span>TAThouse</span>
          </span>
        </div>
      </div>

      {metricsEntries.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50/80 border-b border-slate-100 px-4 sm:px-6 py-3">
          {metricsEntries.map(([key, value]) => (
            <div
              key={key}
              className="rounded-lg bg-white border border-slate-200/80 px-3 py-2 min-w-0"
            >
              <div className="text-[11px] uppercase tracking-wider text-slate-500 truncate">
                {key.replace(/_/g, " ")}
              </div>
              <div className="text-sm sm:text-base font-semibold text-slate-900 mt-0.5 break-words">
                {typeof value === "object"
                  ? JSON.stringify(value)
                  : String(value)}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="px-4 sm:px-6 py-4">
        <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-slate-700">
          {report.content_markdown}
        </pre>
      </div>
    </article>
  );
}
