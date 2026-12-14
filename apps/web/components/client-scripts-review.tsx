"use client";

import { useMemo, useState, useTransition } from "react";
import {
  Calendar,
  CheckCircle2,
  Loader2,
  MessageSquarePlus,
  Sparkles,
} from "lucide-react";
import {
  approveScriptAction,
  requestEditsAction,
} from "@/app/(portal)/portal/[brandSlug]/actions";
import { ContentAssetsDisplay } from "@/components/content-assets-display";
import { StatusBadge } from "@/components/status-badge";
import { getPlatformLabel } from "@/lib/constants";
import { getContentMetadata, type ContentItem } from "@/types/database";
import { AutoResizeTextarea } from "@/components/ui/auto-resize-textarea";

interface ClientScriptsReviewProps {
  brandSlug: string;
  brandName: string;
  items: ContentItem[];
}

export function ClientScriptsReview({
  brandSlug,
  brandName,
  items,
}: ClientScriptsReviewProps) {
  const [filter, setFilter] = useState<"review" | "approved" | "all">("review");
  const [editingFeedbackId, setEditingFeedbackId] = useState<string | null>(
    null,
  );
  const [feedbackDraft, setFeedbackDraft] = useState<Record<string, string>>(
    {},
  );
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const reviewCount = items.filter((i) => i.status === "client_review").length;
  const approvedCount = items.filter((i) => i.status === "approved").length;

  const visibleItems = useMemo(() => {
    if (filter === "review") {
      return items.filter((i) => i.status === "client_review");
    }
    if (filter === "approved") {
      return items.filter((i) => i.status === "approved");
    }
    return items;
  }, [filter, items]);

  function handleApprove(itemId: string) {
    setErrorBanner(null);
    startTransition(async () => {
      const result = await approveScriptAction(brandSlug, itemId);
      if (!result.ok) {
        setErrorBanner(result.error ?? "Failed to approve script.");
      }
    });
  }

  function handleRequestEdits(itemId: string) {
    setErrorBanner(null);
    const notes = feedbackDraft[itemId] ?? "";
    startTransition(async () => {
      const result = await requestEditsAction(brandSlug, itemId, notes);
      if (!result.ok) {
        setErrorBanner(result.error ?? "Failed to submit feedback.");
        return;
      }
      setEditingFeedbackId(null);
      setFeedbackDraft((prev) => ({ ...prev, [itemId]: "" }));
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          {brandName} — Script Preview & Sign-Off
        </h1>
        <p className="text-sm text-slate-600">
          Review upcoming hooks, scripts, and captions. Approve to lock
          for shoot or send revision notes back to your creative team.
        </p>
      </div>

      {errorBanner && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {errorBanner}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setFilter("review")}
          className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition ${
            filter === "review"
              ? "border-indigo-500 bg-indigo-50 text-indigo-800"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          Ready for Review ({reviewCount})
        </button>
        <button
          type="button"
          onClick={() => setFilter("approved")}
          className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition ${
            filter === "approved"
              ? "border-emerald-500 bg-emerald-50 text-emerald-800"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          Approved ({approvedCount})
        </button>
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition ${
            filter === "all"
              ? "border-slate-800 bg-slate-900 text-white"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          All Active Scripts ({items.length})
        </button>
      </div>

      {visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Sparkles className="h-8 w-8 text-emerald-600 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-800">
            {filter === "review"
              ? "All pending scripts have been reviewed."
              : "No scripts found in this view."}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Check Production Progress to follow approved scripts through shoot
            and editing.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleItems.map((item) => {
            const canRespond =
              item.status === "client_review" || item.status === "approved";
            const isFeedbackOpen = editingFeedbackId === item.id;
            const meta = getContentMetadata(item.metadata);

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden"
              >
                <div className="border-b border-slate-100 px-4 sm:px-6 py-4 flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={item.status} />
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {getPlatformLabel(item.platform)}
                      </span>
                      {item.scheduled_date && (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                          <Calendar className="h-3.5 w-3.5" />
                          Target: {item.scheduled_date}
                        </span>
                      )}
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      {item.title}
                    </h2>
                  </div>

                  {canRespond && (
                    <div className="flex flex-wrap items-center gap-2">
                      {item.status !== "approved" && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleApprove(item.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 transition"
                        >
                          {isPending ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          Approve Script
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          setEditingFeedbackId(isFeedbackOpen ? null : item.id)
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition"
                      >
                        <MessageSquarePlus className="h-3.5 w-3.5" />
                        Request Edits
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
                  <div className="lg:col-span-2 p-4 sm:p-6 space-y-4">
                    {item.hook && (
                      <div>
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                          Opening Hook
                        </h3>
                        <p className="text-sm font-medium text-slate-900 bg-emerald-50/60 border border-emerald-100 rounded-lg p-3">
                          {item.hook}
                        </p>
                      </div>
                    )}

                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                        Script Body
                      </h3>
                      <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-slate-700 bg-slate-50 rounded-lg p-3.5 border border-slate-100">
                        {item.script_body || "Script body pending."}
                      </pre>
                    </div>

                    <ContentAssetsDisplay
                      references={meta.references ?? []}
                      editedDraftUrl={meta.edited_draft_url}
                      publishedUrl={item.published_url}
                      isClientView
                    />
                  </div>

                  <div className="p-4 sm:p-6 space-y-4 bg-slate-50/40">
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                        Caption
                      </h3>
                      <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-800 bg-white rounded-lg p-3 border border-slate-200/80">
                        {item.caption || "Caption pending."}
                      </pre>
                    </div>

                    {item.visual_notes && (
                      <div>
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                          Visual Direction
                        </h3>
                        <p className="text-xs leading-relaxed text-slate-600 bg-white rounded-lg p-3 border border-slate-200/80">
                          {item.visual_notes}
                        </p>
                      </div>
                    )}

                    {item.client_feedback && (
                      <div>
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-700 mb-1">
                          Last Revision Note
                        </h3>
                        <p className="text-xs text-amber-900 bg-amber-50 rounded-lg p-3 border border-amber-200">
                          {item.client_feedback}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {isFeedbackOpen && (
                  <div className="border-t border-amber-200 bg-amber-50/70 px-6 py-4 space-y-3">
                    <label className="block text-xs font-semibold text-amber-950">
                      What would you like adjusted in this script or caption?
                    </label>
                    <AutoResizeTextarea
                      minRows={2}
                      maxRows={10}
                      value={feedbackDraft[item.id] ?? ""}
                      onChange={(e) =>
                        setFeedbackDraft((prev) => ({
                          ...prev,
                          [item.id]: e.target.value,
                        }))
                      }
                      placeholder="e.g. Mention XRF lab-verified batch testing explicitly in frame 2..."
                      className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-amber-500"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingFeedbackId(null)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleRequestEdits(item.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
                      >
                        {isPending && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        Submit Revision Request
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
