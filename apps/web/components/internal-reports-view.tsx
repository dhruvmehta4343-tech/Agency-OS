"use client";

import { useMemo, useState, useTransition } from "react";
import { Eye, EyeOff, Loader2, Plus, X } from "lucide-react";
import {
  createReportAction,
  toggleReportVisibilityAction,
} from "@/app/(internal)/[brandSlug]/actions";
import { ReportCard } from "@/components/report-viewer";
import { DatePickerPopover } from "@/components/date-picker-popover";
import { REPORT_TYPE_LABELS } from "@/lib/constants";
import type { Report, ReportType } from "@/types/database";

interface InternalReportsViewProps {
  brandSlug: string;
  brandName: string;
  reports: Report[];
}

export function InternalReportsView({
  brandSlug,
  brandName,
  reports,
}: InternalReportsViewProps) {
  const [typeFilter, setTypeFilter] = useState<ReportType | "all">("all");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const filteredReports = useMemo(() => {
    if (typeFilter === "all") return reports;
    return reports.filter((r) => r.report_type === typeFilter);
  }, [reports, typeFilter]);

  function handleCreate(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await createReportAction(brandSlug, formData);
      if (!result.ok) {
        setError(result.error ?? "Could not save report.");
        return;
      }
      setShowCreateModal(false);
    });
  }

  function handleToggleVisibility(report: Report) {
    setError(null);
    startTransition(async () => {
      const result = await toggleReportVisibilityAction(
        brandSlug,
        report.id,
        !report.is_client_visible,
      );
      if (!result.ok) {
        setError(result.error ?? "Failed to update visibility.");
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {brandName} — Research & Analytics Reports
          </h1>
          <p className="text-sm text-slate-600">
            Weekly AI trend research, performance diagnostics, and client-ready
            digests.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 shadow-sm transition"
        >
          <Plus className="h-4 w-4" />
          Publish Report
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(["all", "weekly_research", "weekly_analytics", "campaign", "audit"] as const).map(
          (type) => {
            const active = typeFilter === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => setTypeFilter(type)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {type === "all" ? "All Reports" : REPORT_TYPE_LABELS[type]}
              </button>
            );
          },
        )}
      </div>

      {filteredReports.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-sm font-medium text-slate-800">
            No reports published yet.
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Publish a Weekly AI Research or Performance Analytics report manually
            or via Paperclip workers in Phase 4.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredReports.map((report) => (
            <ReportCard
              key={report.id}
              report={report}
              showVisibilityBadge
              visibilityAction={
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleToggleVisibility(report)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  {report.is_client_visible ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" /> Hide from Client
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" /> Share with Client
                    </>
                  )}
                </button>
              }
            />
          ))}
        </div>
      )}

      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-2 sm:p-4">
          <div className="w-full max-w-2xl max-h-[92vh] rounded-2xl bg-white shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 sm:px-6 py-4 shrink-0">
              <h2 className="text-base sm:text-lg font-semibold text-slate-900">
                Publish Report
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form action={handleCreate} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Report Type
                  </label>
                  <select
                    name="report_type"
                    defaultValue="weekly_research"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="weekly_research">Weekly AI Research</option>
                    <option value="weekly_analytics">
                      Weekly Performance Analytics
                    </option>
                    <option value="campaign">Campaign Report</option>
                    <option value="audit">Brand Audit</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Title *
                  </label>
                  <input
                    name="title"
                    required
                    placeholder="e.g. Week 49 Biofortified Staples Hook Research"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Period Start
                  </label>
                  <DatePickerPopover
                    name="period_start"
                    value={periodStart}
                    onChange={setPeriodStart}
                    placeholder="Select start date"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Period End
                  </label>
                  <DatePickerPopover
                    name="period_end"
                    value={periodEnd}
                    onChange={setPeriodEnd}
                    placeholder="Select end date"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Executive Summary
                </label>
                <input
                  name="summary"
                  placeholder="Key takeaways in 1-2 lines..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Metrics JSON (optional)
                </label>
                <input
                  name="metrics_json"
                  placeholder='{"views": 42000, "saves": 1240, "engagement_rate": "4.8%"}'
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Report Markdown *
                </label>
                <textarea
                  name="content_markdown"
                  required
                  rows={6}
                  placeholder="## Key Findings&#10;- Parents responded strongly to XRF lab verification clips..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  name="is_client_visible"
                  defaultChecked
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                Visible in Client Portal
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  Publish Report
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
