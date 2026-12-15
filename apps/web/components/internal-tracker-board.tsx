"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  Cloud,
  CloudOff,
  ExternalLink,
  FileDown,
  Film,
  FolderOpen,
  Layers,
  Link2,
  ListChecks,
  Loader2,
  MessageSquareWarning,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
  X,
} from "lucide-react";
import {
  bulkDeleteContentItemsAction,
  bulkUpdateContentStatusAction,
  createContentItemAction,
  updateContentItemAction,
} from "@/app/(internal)/[brandSlug]/actions";
import { ContentAssetsDisplay } from "@/components/content-assets-display";
import { DatePickerPopover } from "@/components/date-picker-popover";
import { ImageDropzone } from "@/components/image-dropzone";
import { StatusBadge } from "@/components/status-badge";
import {
  AutoResizeTextarea,
  DataTable,
  type DataTableColumn,
  SlideOverDrawer,
} from "@/components/ui";
import { exportScriptsToPDF } from "@/lib/pdf-export";
import {
  parseBrandComplianceProfile,
  runBrandComplianceCheck,
  type ComplianceCheckResult,
  type ComplianceRule,
} from "@/lib/compliance";
import {
  CONTENT_TYPE_OPTIONS,
  PIPELINE_STAGES,
  PLATFORM_OPTIONS,
  getPlatformLabel,
} from "@/lib/constants";
import type { ConvertedWebPResult } from "@/lib/image-webp";
import { createClient } from "@/lib/supabase/client";
import {
  getContentMetadata,
  type ContentItem,
  type ContentReference,
  type ContentStatus,
} from "@/types/database";

interface InternalTrackerBoardProps {
  brandId?: string;
  brandSlug: string;
  brandName: string;
  brandSettings?: Record<string, unknown> | null;
  aiEnabled?: boolean;
  items: ContentItem[];
}

interface AICheckSuggestion {
  summary: string;
  grammarFixes: string[];
  factChecks: string[];
  suggestions: {
    hook?: string | null;
    script_body?: string | null;
    caption?: string | null;
    visual_notes?: string | null;
  };
}

function makeRefId(): string {
  return `ref-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function stageLabelOf(status: ContentStatus): string {
  return (
    PIPELINE_STAGES.find((stage) => stage.value === status)?.label ?? status
  );
}

/**
 * Stages worth a one-tap shortcut from any card: the three handoffs people
 * actually move scripts through by hand, in pipeline order.
 */
const QUICK_MOVE_STAGES: ContentStatus[] = [
  "approved",
  "shooting",
  "editing",
];

export function InternalTrackerBoard({
  brandId,
  brandSlug,
  brandName,
  brandSettings,
  aiEnabled = true,
  items,
}: InternalTrackerBoardProps) {
  const { pillars: brandPillars, rules: brandComplianceRules } =
    parseBrandComplianceProfile(brandSettings);
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<ContentStatus | "all">(
    "all",
  );
  const [platformFilter, setPlatformFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingItem, setEditingItem] = useState<ContentItem | null>(null);
  const [quickLinkTarget, setQuickLinkTarget] = useState<{
    itemId: string;
    field: "raw_data_url" | "edited_draft_url";
  } | null>(null);
  const [quickLinkValue, setQuickLinkValue] = useState("");
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [conflictServerItem, setConflictServerItem] =
    useState<ContentItem | null>(null);
  const [pendingFormData, setPendingFormData] = useState<FormData | null>(null);
  const [view, setView] = useState<"cards" | "list">("cards");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = localStorage.getItem(`tathouse:tracker-view:${brandSlug}`);
    if (saved === "cards" || saved === "list") {
      setView(saved);
    }
  }, [brandSlug]);

  const handleViewChange = (nextView: "cards" | "list") => {
    setView(nextView);
    try {
      localStorage.setItem(`tathouse:tracker-view:${brandSlug}`, nextView);
    } catch {}
  };
  const [confirmDeleteIds, setConfirmDeleteIds] = useState<string[] | null>(
    null,
  );
  const [notice, setNotice] = useState<{
    text: string;
    actionLabel?: string;
    action?: () => void;
  } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const [isPending, startTransition] = useTransition();

  function showNotice(
    text: string,
    action?: { label: string; run: () => void },
  ) {
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    setNotice({
      text,
      actionLabel: action?.label,
      action: action?.run,
    });
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 6000);
  }

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  // Lightweight Supabase Realtime sync for multi-user collaboration
  useEffect(() => {
    if (!brandId) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`brand-content:${brandId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "content_items",
          filter: `brand_id=eq.${brandId}`,
        },
        () => {
          router.refresh();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [brandId, router]);

  const stageCounts = useMemo(() => {
    const counts = {} as Record<ContentStatus, number>;
    for (const stage of PIPELINE_STAGES) {
      counts[stage.value] = 0;
    }
    for (const item of items) {
      counts[item.status] = (counts[item.status] ?? 0) + 1;
    }
    return counts;
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (platformFilter !== "all" && item.platform !== platformFilter)
        return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.hook ?? "").toLowerCase().includes(q) ||
        (item.caption ?? "").toLowerCase().includes(q)
      );
    });
  }, [items, platformFilter, query, statusFilter]);

  // Selection is always scoped to what is actually on screen, so "Select all"
  // and bulk actions can never touch items hidden by a filter.
  const selectableIds = useMemo(
    () => filteredItems.map((item) => item.id),
    [filteredItems],
  );
  const selectedInView = useMemo(
    () => selectableIds.filter((id) => selectedIds.has(id)),
    [selectableIds, selectedIds],
  );
  const selectedItems = useMemo(
    () => items.filter((item) => selectedIds.has(item.id)),
    [items, selectedIds],
  );
  const allInViewSelected =
    selectableIds.length > 0 && selectedInView.length === selectableIds.length;

  // Nothing prunes stale ids on purpose: every consumer above filters the
  // selection through live items, so an id deleted elsewhere is already out
  // of "Select all", the counter and every bulk action.

  function toggleSelected(itemId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  }

  function toggleSelectAllInView() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allInViewSelected) {
        for (const id of selectableIds) next.delete(id);
      } else {
        for (const id of selectableIds) next.add(id);
      }
      return next;
    });
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  function handleStatusChange(itemId: string, nextStatus: ContentStatus) {
    setErrorBanner(null);
    const stageLabel = stageLabelOf(nextStatus);
    startTransition(async () => {
      const result = await updateContentItemAction(brandSlug, itemId, {
        status: nextStatus,
      });
      if (!result.ok) {
        setErrorBanner(result.error ?? "Failed to update status.");
        return;
      }
      showNotice(`Moved to ${stageLabel}.`);
    });
  }

  function handleBulkStatusChange(nextStatus: ContentStatus) {
    const ids = selectedInView;
    if (ids.length === 0) return;
    setErrorBanner(null);
    const stageLabel = stageLabelOf(nextStatus);
    clearSelection();
    startTransition(async () => {
      const result = await bulkUpdateContentStatusAction(brandSlug, ids, nextStatus);
      if (!result.ok) {
        setErrorBanner(result.error ?? "Failed to move the selected items.");
        return;
      }
      showNotice(`${result.count ?? ids.length} items moved to ${stageLabel}.`);
    });
  }

  function handleBulkExportPDF() {
    const targets = selectedItems.length > 0 ? selectedItems : filteredItems;
    if (targets.length === 0) return;
    exportScriptsToPDF(targets, brandName);
    showNotice(
      selectedItems.length > 0
        ? `Opened a print-ready PDF of ${targets.length} selected scripts.`
        : `Opened a print-ready PDF of all ${targets.length} filtered scripts.`,
    );
  }

  function handleBulkDeleteRequest() {
    const ids = selectedInView;
    if (ids.length === 0) return;
    setErrorBanner(null);
    setConfirmDeleteIds(ids);
  }

  function handleConfirmBulkDelete() {
    const ids = confirmDeleteIds;
    if (!ids || ids.length === 0) return;
    const idSet = new Set(ids);
    const snapshot = items.filter((item) => idSet.has(item.id));
    setErrorBanner(null);
    setConfirmDeleteIds(null);
    clearSelection();
    startTransition(async () => {
      const result = await bulkDeleteContentItemsAction(brandSlug, ids);
      if (!result.ok) {
        setErrorBanner(result.error ?? "Failed to delete the selected items.");
        return;
      }
      const count = result.count ?? ids.length;
      showNotice(`Deleted ${count} item${count === 1 ? "" : "s"}.`, {
        label: "Undo",
        run: () => restoreDeletedItems(snapshot),
      });
    });
  }

  // Undo path: recreate the deleted rows from the snapshot taken before the
  // delete ran. Pipeline fields are restored; the rows get fresh ids, which is
  // the honest trade-off of an undo without a trash column.
  function restoreDeletedItems(snapshot: ContentItem[]) {
    if (snapshot.length === 0) return;
    setErrorBanner(null);
    startTransition(async () => {
      let restored = 0;
      let lastError: string | null = null;
      for (const item of snapshot) {
        const form = new FormData();
        form.set("title", item.title);
        form.set("platform", item.platform);
        form.set("content_type", item.content_type);
        form.set("status", item.status);
        form.set("hook", item.hook ?? "");
        form.set("script_body", item.script_body ?? "");
        form.set("caption", item.caption ?? "");
        form.set("visual_notes", item.visual_notes ?? "");
        form.set("scheduled_date", item.scheduled_date ?? "");
        form.set("published_url", item.published_url ?? "");
        form.set("metadata_json", JSON.stringify(item.metadata ?? {}));
        const outcome = await createContentItemAction(brandSlug, form);
        if (outcome.ok) restored += 1;
        else lastError = outcome.error ?? "Restore failed.";
      }
      if (restored > 0) {
        showNotice(
          `Restored ${restored} item${restored === 1 ? "" : "s"}${
            lastError ? " (some could not be restored)" : ""
          }.`,
        );
      } else {
        setErrorBanner(lastError ?? "Could not restore the deleted items.");
      }
    });
  }

  function handleQuickDriveSave(
    item: ContentItem,
    field: "raw_data_url" | "edited_draft_url",
  ) {
    const trimmed = quickLinkValue.trim() || null;
    setErrorBanner(null);
    startTransition(async () => {
      const result = await updateContentItemAction(brandSlug, item.id, {
        metadata: { [field]: trimmed },
      });
      if (!result.ok) {
        setErrorBanner(result.error ?? "Failed to save Drive link.");
        return;
      }
      setQuickLinkTarget(null);
      setQuickLinkValue("");
    });
  }

  function handleCreateSubmit(formData: FormData) {
    setErrorBanner(null);
    startTransition(async () => {
      const result = await createContentItemAction(brandSlug, formData);
      if (!result.ok) {
        setErrorBanner(result.error ?? "Failed to create content item.");
        return;
      }
      try {
        window.localStorage.removeItem(`tathouse:draft:${brandSlug}:new`);
      } catch {
        // Ignore storage error
      }
      setShowCreateModal(false);
    });
  }

  function submitEditWithConflictCheck(
    formData: FormData,
    forceOverwrite = false,
  ) {
    if (!editingItem) return;
    setErrorBanner(null);
    setConflictServerItem(null);

    let parsedMeta = getContentMetadata(editingItem.metadata);
    const rawMetaJson = formData.get("metadata_json");
    if (typeof rawMetaJson === "string" && rawMetaJson.trim()) {
      try {
        parsedMeta = JSON.parse(rawMetaJson);
      } catch {
        // Keep parsedMeta fallback
      }
    }

    const expectedUpdatedAt = forceOverwrite
      ? undefined
      : String(formData.get("expected_updated_at") ?? editingItem.updated_at);

    startTransition(async () => {
      const result = await updateContentItemAction(brandSlug, editingItem.id, {
        title: String(formData.get("title") ?? "").trim(),
        platform: String(formData.get("platform") ?? "instagram_reel"),
        content_type: String(formData.get("content_type") ?? "short_video"),
        status: String(formData.get("status") ?? "idea") as ContentStatus,
        hook: String(formData.get("hook") ?? "").trim() || null,
        script_body: String(formData.get("script_body") ?? "").trim() || null,
        caption: String(formData.get("caption") ?? "").trim() || null,
        visual_notes: String(formData.get("visual_notes") ?? "").trim() || null,
        scheduled_date:
          String(formData.get("scheduled_date") ?? "").trim() || null,
        published_url:
          String(formData.get("published_url") ?? "").trim() || null,
        metadata: parsedMeta,
        expected_updated_at: expectedUpdatedAt,
      });
      if (result.conflict && result.serverItem) {
        setConflictServerItem(result.serverItem);
        setPendingFormData(formData);
        return;
      }
      if (!result.ok) {
        setErrorBanner(result.error ?? "Failed to save changes.");
        return;
      }
      try {
        window.localStorage.removeItem(
          `tathouse:draft:${brandSlug}:${editingItem.id}`,
        );
      } catch {
        // Ignore
      }
      setPendingFormData(null);
      setEditingItem(null);
    });
  }

  const listColumns: DataTableColumn<ContentItem>[] = useMemo(
    () => [
      {
        key: "select",
        header: <span className="sr-only">Select</span>,
        cell: (item) => (
          <input
            type="checkbox"
            aria-label={`Select ${item.title}`}
            checked={selectedIds.has(item.id)}
            onChange={() => toggleSelected(item.id)}
            className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        ),
        className: "w-10",
        headerClassName: "w-10",
      },
      {
        key: "title",
        header: "Title & Hook",
        cell: (item) => {
          const meta = getContentMetadata(item.metadata);
          const refs = meta.references ?? [];
          return (
            <div className="space-y-1 py-0.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-slate-900">
                  {item.title}
                </span>
                <span className="text-[11px] font-medium text-slate-600 bg-slate-100 rounded px-1.5 py-0.5">
                  {getPlatformLabel(item.platform)}
                </span>
                {refs.length > 0 && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                    <Sparkles className="h-3 w-3" />
                    {refs.length} refs
                  </span>
                )}
              </div>
              {item.hook && (
                <p className="text-xs text-slate-500 line-clamp-1">
                  <span className="font-medium text-slate-700">Hook:</span>{" "}
                  {item.hook}
                </p>
              )}
            </div>
          );
        },
      },
      {
        key: "status",
        header: "Stage",
        cell: (item) => <StatusBadge status={item.status} />,
      },
      {
        key: "scheduled",
        header: "Scheduled",
        cell: (item) =>
          item.scheduled_date ? (
            <span className="inline-flex items-center gap-1 text-xs text-slate-600">
              <Calendar className="h-3 w-3 text-slate-400" />
              {item.scheduled_date}
            </span>
          ) : (
            <span className="text-xs text-slate-400">Unscheduled</span>
          ),
      },
      {
        key: "actions",
        header: "Actions",
        cell: (item) => (
          <div className="flex items-center justify-end gap-1.5">
            <select
              aria-label={`Change stage for ${item.title}`}
              disabled={isPending}
              value=""
              onChange={(e) => {
                if (e.target.value) {
                  handleStatusChange(
                    item.id,
                    e.target.value as ContentStatus,
                  );
                }
              }}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:border-sky-300 hover:text-sky-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="">Move to…</option>
              {PIPELINE_STAGES.filter(
                (stage) => stage.value !== item.status,
              ).map((stage) => (
                <option key={stage.value} value={stage.value}>
                  {stage.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setEditingItem(item)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Pencil className="h-3 w-3" />
              Edit
            </button>
          </div>
        ),
        className: "text-right",
        headerClassName: "text-right",
      },
    ],
    [selectedIds, isPending]
  );

  function handleEditSubmit(formData: FormData) {
    submitEditWithConflictCheck(formData, false);
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-white shadow-2xl"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span className="min-w-0 flex-1">{notice.text}</span>
          {notice.actionLabel && notice.action && (
            <button
              type="button"
              onClick={() => {
                notice.action?.();
                setNotice(null);
              }}
              disabled={isPending}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-slate-700 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-emerald-400"
            >
              <Undo2 className="h-3.5 w-3.5" />
              {notice.actionLabel}
            </button>
          )}
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss message"
            className="shrink-0 rounded-md p-1 text-slate-400 hover:text-white focus:outline-none focus:ring-2 focus:ring-emerald-400"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {brandName} — Production Pipeline
          </h1>
          <p className="text-sm text-slate-600">
            Manage content from ideation through script approval, references,
            shoot, edit Drive links, and publishing.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 shadow-sm transition w-full sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          New Content Item
        </button>
      </div>

      {errorBanner && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 flex items-center justify-between gap-2">
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-rose-600 hover:text-rose-800 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Stage summary pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        {PIPELINE_STAGES.map((stage) => {
          const active = statusFilter === stage.value;
          return (
            <button
              key={stage.value}
              type="button"
              onClick={() =>
                setStatusFilter(active ? "all" : stage.value)
              }
              className={`rounded-xl border p-3 text-left transition ${
                active
                  ? "border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`h-2 w-2 rounded-full ${stage.dotClass}`} />
                <span className="text-lg font-bold text-slate-900">
                  {stageCounts[stage.value]}
                </span>
              </div>
              <div className="mt-1 text-xs font-medium text-slate-700 truncate">
                {stage.label}
              </div>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="relative flex-1 min-w-0">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search titles, hooks, captions..."
            className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as ContentStatus | "all")
            }
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-700"
          >
            <option value="all">All Stages ({items.length})</option>
            {PIPELINE_STAGES.map((stage) => (
              <option key={stage.value} value={stage.value}>
                {stage.label} ({stageCounts[stage.value]})
              </option>
            ))}
          </select>

          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-700"
          >
            <option value="all">All Platforms</option>
            {PLATFORM_OPTIONS.map((platform) => (
              <option key={platform.value} value={platform.value}>
                {platform.label}
              </option>
            ))}
          </select>

          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-medium">
            <button
              type="button"
              data-testid="tracker-view-cards"
              aria-pressed={view === "cards"}
              onClick={() => handleViewChange("cards")}
              className={`rounded-md px-2.5 py-1 transition ${
                view === "cards"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Cards
            </button>
            <button
              type="button"
              data-testid="tracker-view-list"
              aria-pressed={view === "list"}
              onClick={() => handleViewChange("list")}
              className={`rounded-md px-2.5 py-1 transition ${
                view === "list"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              List
            </button>
          </div>
        </div>
      </div>

      {/* Selection + bulk action bar */}
      {filteredItems.length > 0 && (
        <div className="static lg:sticky lg:top-16 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 shadow-sm backdrop-blur">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              aria-label="Select all items in view"
              checked={allInViewSelected}
              ref={(el) => {
                if (el)
                  el.indeterminate =
                    selectedInView.length > 0 && !allInViewSelected;
              }}
              onChange={toggleSelectAllInView}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <ListChecks className="h-3.5 w-3.5 text-slate-400" />
            {allInViewSelected ? "Deselect all" : "Select all"} in view
          </label>

          <span className="text-xs text-slate-500">
            {selectedInView.length > 0
              ? `${selectedInView.length} of ${filteredItems.length} selected`
              : `${filteredItems.length} shown`}
          </span>

          {selectedInView.length > 0 && (
            <button
              type="button"
              onClick={clearSelection}
              className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              Clear
            </button>
          )}

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleBulkExportPDF}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <FileDown className="h-3.5 w-3.5 text-emerald-600" />
              {selectedInView.length > 0
                ? "Export selected PDF"
                : "Export all in view (PDF)"}
            </button>

            {selectedInView.length > 0 && (
              <>
                <span className="hidden items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-slate-400 sm:inline-flex">
                  <Layers className="h-3.5 w-3.5" />
                  Move
                </span>
                {QUICK_MOVE_STAGES.map((stage) => (
                  <button
                    key={stage}
                    type="button"
                    disabled={isPending}
                    onClick={() => handleBulkStatusChange(stage)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {stageLabelOf(stage)}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleBulkDeleteRequest}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Items list */}
      {filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-sm font-medium text-slate-800">
            No content items match this filter.
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Create a new idea or script to start the {brandName} production
            pipeline.
          </p>
        </div>
      ) : view === "list" ? (
        <DataTable
          columns={listColumns}
          rows={filteredItems}
          rowKey={(item) => item.id}
          emptyState={
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <p className="text-sm font-medium text-slate-800">
                No content items match this filter.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Create a new idea or script to start the {brandName} production
                pipeline.
              </p>
            </div>
          }
        />
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => {
            const meta = getContentMetadata(item.metadata);
            const refs = meta.references ?? [];
            const stageIndex = PIPELINE_STAGES.findIndex(
              (stage) => stage.value === item.status,
            );
            const nextStage =
              stageIndex >= 0 && stageIndex < PIPELINE_STAGES.length - 1
                ? PIPELINE_STAGES[stageIndex + 1]
                : null;
            const showEditingButtons =
              item.status === "editing" ||
              Boolean(meta.raw_data_url) ||
              Boolean(meta.edited_draft_url);
            const isQuickOpen = quickLinkTarget?.itemId === item.id;

            return (
              <div
                key={item.id}
                className={`rounded-xl border bg-white p-4 shadow-sm transition space-y-3 ${
                  selectedIds.has(item.id)
                    ? "border-emerald-400 ring-1 ring-emerald-400"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      aria-label={`Select ${item.title}`}
                      checked={selectedIds.has(item.id)}
                      onChange={() => toggleSelected(item.id)}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={item.status} />
                      <span className="text-xs font-medium text-slate-600 bg-slate-100 rounded-md px-2 py-0.5">
                        {getPlatformLabel(item.platform)}
                      </span>
                      {item.scheduled_date && (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                          <Calendar className="h-3.5 w-3.5" />
                          {item.scheduled_date}
                        </span>
                      )}
                      {refs.length > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                          <Sparkles className="h-3 w-3" />
                          {refs.length} ref{refs.length === 1 ? "" : "s"}
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-semibold text-slate-900 break-words">
                      {item.title}
                    </h3>

                    {item.hook && (
                      <p className="text-sm text-slate-600 line-clamp-2">
                        <span className="font-medium text-slate-800">Hook:</span>{" "}
                        {item.hook}
                      </p>
                    )}

                    {item.client_feedback && (
                      <div className="mt-2 inline-flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
                        <MessageSquareWarning className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-600" />
                        <span>
                          <strong>Client Feedback:</strong>{" "}
                          {item.client_feedback}
                        </span>
                      </div>
                    )}
                    </div>
                  </div>

                  <div className="flex w-full shrink-0 flex-wrap items-center justify-between gap-2 md:w-auto">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {nextStage && (
                        <button
                          data-testid={`advance-${item.id}`}
                          type="button"
                          disabled={isPending}
                          title={`Move "${item.title}" to ${stageLabelOf(nextStage.value)}`}
                          onClick={() =>
                            handleStatusChange(item.id, nextStage.value)
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-sky-800 hover:border-sky-300 hover:bg-sky-50 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-sky-500"
                        >
                          Advance to {nextStage.label}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <select
                        aria-label={`Change stage for ${item.title}`}
                        disabled={isPending}
                        value=""
                        onChange={(e) => {
                          if (e.target.value) {
                            handleStatusChange(
                              item.id,
                              e.target.value as ContentStatus,
                            );
                          }
                        }}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
                      >
                        <option value="">Move to…</option>
                        {PIPELINE_STAGES.filter(
                          (stage) => stage.value !== item.status,
                        ).map((stage) => (
                          <option key={stage.value} value={stage.value}>
                            {stage.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingItem(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>

                      <button
                        type="button"
                        disabled={isPending}
                        aria-label={`Delete ${item.title}`}
                        title="Delete item"
                        onClick={() => {
                          setErrorBanner(null);
                          setConfirmDeleteIds([item.id]);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Editing Stage Two-Button Drive Bar + Published Link */}
                {(showEditingButtons || item.published_url) && (
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                    {showEditingButtons && (
                      <>
                        {meta.raw_data_url ? (
                          <div className="inline-flex items-center rounded-lg border border-amber-200 bg-amber-50 overflow-hidden">
                            <a
                              href={meta.raw_data_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                            >
                              <FolderOpen className="h-3.5 w-3.5 text-amber-600" />
                              Raw Data Link
                              <ExternalLink className="h-3 w-3" />
                            </a>
                            <button
                              type="button"
                              title="Update Raw Data Link"
                              onClick={() => {
                                setQuickLinkTarget({
                                  itemId: item.id,
                                  field: "raw_data_url",
                                });
                                setQuickLinkValue(meta.raw_data_url ?? "");
                              }}
                              className="border-l border-amber-200 px-2 py-1.5 text-amber-700 hover:bg-amber-100"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setQuickLinkTarget({
                                itemId: item.id,
                                field: "raw_data_url",
                              });
                              setQuickLinkValue("");
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-amber-300 bg-amber-50/70 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                          >
                            <FolderOpen className="h-3.5 w-3.5 text-amber-600" />
                            + Raw Data Link (Drive)
                          </button>
                        )}

                        {meta.edited_draft_url ? (
                          <div className="inline-flex items-center rounded-lg border border-sky-200 bg-sky-50 overflow-hidden">
                            <a
                              href={meta.edited_draft_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100"
                            >
                              <Film className="h-3.5 w-3.5 text-sky-600" />
                              Edited Draft
                              <ExternalLink className="h-3 w-3" />
                            </a>
                            <button
                              type="button"
                              title="Update Edited Draft Link"
                              onClick={() => {
                                setQuickLinkTarget({
                                  itemId: item.id,
                                  field: "edited_draft_url",
                                });
                                setQuickLinkValue(meta.edited_draft_url ?? "");
                              }}
                              className="border-l border-sky-200 px-2 py-1.5 text-sky-700 hover:bg-sky-100"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setQuickLinkTarget({
                                itemId: item.id,
                                field: "edited_draft_url",
                              });
                              setQuickLinkValue("");
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-sky-300 bg-sky-50/70 px-2.5 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100"
                          >
                            <Film className="h-3.5 w-3.5 text-sky-600" />
                            + Edited Draft (Drive)
                          </button>
                        )}
                      </>
                    )}

                    {item.published_url && (
                      <a
                        href={item.published_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        Final / Published Link
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                )}

                {isQuickOpen && quickLinkTarget && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <span className="text-xs font-semibold text-slate-700 shrink-0">
                      {quickLinkTarget.field === "raw_data_url"
                        ? "Raw Data Drive URL:"
                        : "Edited Draft Drive URL:"}
                    </span>
                    <input
                      type="url"
                      value={quickLinkValue}
                      onChange={(e) => setQuickLinkValue(e.target.value)}
                      placeholder="https://drive.google.com/..."
                      className="flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs focus:border-emerald-500 focus:outline-none"
                    />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          handleQuickDriveSave(item, quickLinkTarget.field)
                        }
                        className="rounded-md bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickLinkTarget(null)}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {refs.length > 0 && (
                  <ContentAssetsDisplay references={refs} compact />
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create Modal */}
      {showCreateModal && (
        <ContentFormModal
          title="New Content Item"
          brandSlug={brandSlug}
          aiEnabled={aiEnabled}
          brandPillars={brandPillars}
          customRules={brandComplianceRules}
          isPending={isPending}
          onClose={() => setShowCreateModal(false)}
          onSubmit={handleCreateSubmit}
        />
      )}

      {/* Edit Modal */}
      {editingItem && (
        <ContentFormModal
          key={editingItem.id + ":" + editingItem.updated_at}
          title="Edit Content Item"
          brandSlug={brandSlug}
          aiEnabled={aiEnabled}
          brandPillars={brandPillars}
          customRules={brandComplianceRules}
          initialItem={editingItem}
          isPending={isPending}
          conflictServerItem={conflictServerItem}
          onResolveConflict={(action) => {
            if (action === "keep_theirs" && conflictServerItem) {
              try {
                window.localStorage.removeItem(
                  `tathouse:draft:${brandSlug}:${conflictServerItem.id}`,
                );
              } catch {
                // Ignore
              }
              setEditingItem(conflictServerItem);
              setConflictServerItem(null);
              setPendingFormData(null);
            } else if (action === "overwrite_mine" && pendingFormData) {
              submitEditWithConflictCheck(pendingFormData, true);
            }
          }}
          onClose={() => {
            setConflictServerItem(null);
            setPendingFormData(null);
            setEditingItem(null);
          }}
          onSubmit={handleEditSubmit}
          onDelete={() => {
            setErrorBanner(null);
            setConfirmDeleteIds([editingItem.id]);
          }}
        />
      )}

      <DeleteConfirmationPanel
        items={items}
        deleteIds={confirmDeleteIds}
        isPending={isPending}
        onCancel={() => setConfirmDeleteIds(null)}
        onConfirm={handleConfirmBulkDelete}
      />
    </div>
  );
}

/**
 * Delete confirmation as a right slide-over: names every item about to be
 * removed so a bulk action can never be confirmed blind. Escape and the
 * backdrop both cancel it.
 */
function DeleteConfirmationPanel({
  items,
  deleteIds,
  isPending,
  onCancel,
  onConfirm,
}: {
  items: ContentItem[];
  deleteIds: string[] | null;
  isPending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const targets = deleteIds
    ? items.filter((item) => deleteIds.includes(item.id))
    : [];

  return (
    <SlideOverDrawer
      open={deleteIds !== null}
      onClose={onCancel}
      side="right"
      size="sm"
      title={deleteIds?.length === 1 ? "Delete this script?" : "Delete these scripts?"}
      description="This removes the scripts and their Drive links from the pipeline."
    >
      <div className="flex h-full flex-col">
        <div className="flex-1 space-y-4 px-5 py-4">
          <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>
              {targets.length === 1
                ? "1 item will be deleted. You get 6 seconds to Undo."
                : `${targets.length} items will be deleted. You get 6 seconds to Undo.`}
            </span>
          </div>

          <ul className="max-h-[50vh] space-y-2 overflow-y-auto">
            {targets.map((item) => (
              <li
                key={item.id}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
              >
                <p className="text-sm font-medium text-slate-900 break-words">
                  {item.title}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {stageLabelOf(item.status)} · {getPlatformLabel(item.platform)}
                </p>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center gap-2 border-t border-slate-200 px-5 py-4 shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isPending || targets.length === 0}
            onClick={onConfirm}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-rose-500"
          >
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
            Delete {targets.length > 1 ? `${targets.length} items` : "item"}
          </button>
        </div>
      </div>
    </SlideOverDrawer>
  );
}

interface ContentFormModalProps {
  title: string;
  brandSlug: string;
  aiEnabled: boolean;
  brandPillars: string[];
  customRules: ComplianceRule[];
  initialItem?: ContentItem;
  isPending: boolean;
  conflictServerItem?: ContentItem | null;
  onResolveConflict?: (action: "keep_theirs" | "overwrite_mine") => void;
  onClose: () => void;
  onSubmit: (formData: FormData) => void;
  onDelete?: () => void;
}

function ContentFormModal({
  title,
  brandSlug,
  aiEnabled,
  brandPillars,
  customRules,
  initialItem,
  isPending,
  conflictServerItem,
  onResolveConflict,
  onClose,
  onSubmit,
  onDelete,
}: ContentFormModalProps) {
  const initialMeta = getContentMetadata(initialItem?.metadata);
  const draftKey = `tathouse:draft:${brandSlug}:${initialItem?.id ?? "new"}`;

  const [itemTitle, setItemTitle] = useState(initialItem?.title ?? "");
  const [platform, setPlatform] = useState(
    initialItem?.platform ?? "instagram_reel",
  );
  const [contentType, setContentType] = useState(
    initialItem?.content_type ?? "short_video",
  );
  const [status, setStatus] = useState<ContentStatus>(
    initialItem?.status ?? "idea",
  );
  const [scheduledDate, setScheduledDate] = useState(
    initialItem?.scheduled_date ?? "",
  );
  const [publishedUrl, setPublishedUrl] = useState(
    initialItem?.published_url ?? "",
  );
  const [hook, setHook] = useState(initialItem?.hook ?? "");
  const [scriptBody, setScriptBody] = useState(initialItem?.script_body ?? "");
  const [caption, setCaption] = useState(initialItem?.caption ?? "");
  const [visualNotes, setVisualNotes] = useState(
    initialItem?.visual_notes ?? "",
  );
  const [pillar, setPillar] = useState(initialMeta.pillar ?? "");
  const [isWinner, setIsWinner] = useState(Boolean(initialMeta.is_winner));
  const [complianceResult, setComplianceResult] =
    useState<ComplianceCheckResult | null>(null);

  const [references, setReferences] = useState<ContentReference[]>(
    initialMeta.references ?? [],
  );
  const [rawDataUrl, setRawDataUrl] = useState(initialMeta.raw_data_url ?? "");
  const [editedDraftUrl, setEditedDraftUrl] = useState(
    initialMeta.edited_draft_url ?? "",
  );
  const [driveFolderUrl, setDriveFolderUrl] = useState(
    initialMeta.drive_folder_url ?? "",
  );

  const [newRefTitle, setNewRefTitle] = useState("");
  const [newRefUrl, setNewRefUrl] = useState("");
  const [aiPrompt, setAiPrompt] = useState("");
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [refError, setRefError] = useState<string | null>(null);

  // Offline & Debounced Cloud Autosave State
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );
  const [restoredDraftNotice, setRestoredDraftNotice] = useState(false);
  const [syncStatus, setSyncStatus] = useState<
    "idle" | "saved_local" | "syncing" | "saved_cloud" | "conflict"
  >("idle");
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState(
    initialItem?.updated_at ?? "",
  );
  const hasMountedRef = useRef(false);
  const dirtyRef = useRef(false);

  // AI Check & Permission Diff Review State
  const [aiCheckLoading, setAiCheckLoading] = useState(false);
  const [aiCheckError, setAiCheckError] = useState<string | null>(null);
  const [aiCheckResult, setAiCheckResult] = useState<AICheckSuggestion | null>(
    null,
  );
  const [approvedFields, setApprovedFields] = useState<Record<string, boolean>>({
    hook: true,
    script_body: true,
    caption: true,
    visual_notes: true,
  });

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // Restore unsaved offline draft on open if present
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (!raw) {
        hasMountedRef.current = true;
        return;
      }
      const parsed = JSON.parse(raw) as {
        savedAt?: number;
        title?: string;
        platform?: string;
        contentType?: string;
        status?: ContentStatus;
        scheduledDate?: string;
        publishedUrl?: string;
        hook?: string;
        scriptBody?: string;
        caption?: string;
        visualNotes?: string;
      };
      const serverTime = initialItem?.updated_at
        ? new Date(initialItem.updated_at).getTime()
        : 0;
      if (parsed.savedAt && parsed.savedAt > serverTime) {
        if (parsed.title !== undefined) setItemTitle(parsed.title);
        if (parsed.platform !== undefined) setPlatform(parsed.platform);
        if (parsed.contentType !== undefined) setContentType(parsed.contentType);
        if (parsed.status !== undefined) setStatus(parsed.status);
        if (parsed.scheduledDate !== undefined)
          setScheduledDate(parsed.scheduledDate);
        if (parsed.publishedUrl !== undefined)
          setPublishedUrl(parsed.publishedUrl);
        if (parsed.hook !== undefined) setHook(parsed.hook);
        if (parsed.scriptBody !== undefined) setScriptBody(parsed.scriptBody);
        if (parsed.caption !== undefined) setCaption(parsed.caption);
        if (parsed.visualNotes !== undefined) setVisualNotes(parsed.visualNotes);
        setRestoredDraftNotice(true);
        setSyncStatus("saved_local");
        dirtyRef.current = true;
      }
    } catch {
      // Ignore malformed draft
    } finally {
      hasMountedRef.current = true;
    }
  }, [draftKey, initialItem?.updated_at]);

  // Save draft locally on device + low-pressure 3s debounced cloud autosave for existing items
  useEffect(() => {
    if (!hasMountedRef.current) return;
    dirtyRef.current = true;

    try {
      window.localStorage.setItem(
        draftKey,
        JSON.stringify({
          savedAt: Date.now(),
          title: itemTitle,
          platform,
          contentType,
          status,
          scheduledDate,
          publishedUrl,
          hook,
          scriptBody,
          caption,
          visualNotes,
        }),
      );
      setSyncStatus("saved_local");
    } catch {
      // Ignore storage quota errors
    }

    if (!initialItem?.id || !isOnline || conflictServerItem) {
      return;
    }

    const timer = setTimeout(async () => {
      if (!dirtyRef.current || !itemTitle.trim()) return;
      setSyncStatus("syncing");
      const res = await updateContentItemAction(brandSlug, initialItem.id, {
        title: itemTitle.trim(),
        platform,
        content_type: contentType,
        status,
        hook: hook.trim() || null,
        script_body: scriptBody.trim() || null,
        caption: caption.trim() || null,
        visual_notes: visualNotes.trim() || null,
        scheduled_date: scheduledDate.trim() || null,
        published_url: publishedUrl.trim() || null,
        expected_updated_at: expectedUpdatedAt || undefined,
      }).catch(() => ({ ok: false as const }));

      if ("conflict" in res && res.conflict) {
        setSyncStatus("conflict");
        return;
      }
      if (res.ok) {
        dirtyRef.current = false;
        if ("updatedAt" in res && res.updatedAt) {
          setExpectedUpdatedAt(res.updatedAt);
        }
        try {
          window.localStorage.removeItem(draftKey);
        } catch {
          // Ignore
        }
        setSyncStatus("saved_cloud");
      }
    }, 3000);

    return () => clearTimeout(timer);
  }, [
    brandSlug,
    caption,
    conflictServerItem,
    contentType,
    draftKey,
    expectedUpdatedAt,
    hook,
    initialItem?.id,
    isOnline,
    itemTitle,
    platform,
    publishedUrl,
    scheduledDate,
    scriptBody,
    status,
    visualNotes,
  ]);

  const metadataJson = useMemo(
    () =>
      JSON.stringify({
        ...initialMeta,
        references,
        raw_data_url: rawDataUrl.trim() || null,
        edited_draft_url: editedDraftUrl.trim() || null,
        drive_folder_url: driveFolderUrl.trim() || null,
        pillar: pillar.trim() || null,
        is_winner: isWinner,
      }),
    [
      driveFolderUrl,
      editedDraftUrl,
      initialMeta,
      isWinner,
      pillar,
      rawDataUrl,
      references,
    ],
  );

  function handleRunCompliance() {
    const result = runBrandComplianceCheck(
      {
        title: itemTitle,
        hook,
        script_body: scriptBody,
        caption,
      },
      customRules,
    );
    setComplianceResult(result);
  }

  async function handleRunAiCheck() {
    setAiCheckError(null);
    setAiCheckResult(null);
    setAiCheckLoading(true);
    try {
      const res = await fetch("/api/content/ai-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandSlug,
          title: itemTitle,
          platform,
          contentType,
          hook,
          scriptBody,
          caption,
          visualNotes,
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | (AICheckSuggestion & { error?: string })
        | null;
      if (!res.ok || !data) {
        setAiCheckError(data?.error ?? "AI script review failed.");
        return;
      }
      setAiCheckResult(data);
      setApprovedFields({
        hook: Boolean(data.suggestions?.hook),
        script_body: Boolean(data.suggestions?.script_body),
        caption: Boolean(data.suggestions?.caption),
        visual_notes: Boolean(data.suggestions?.visual_notes),
      });
    } catch {
      setAiCheckError("Network error running AI script review.");
    } finally {
      setAiCheckLoading(false);
    }
  }

  function handleApplyAiSuggestions() {
    if (!aiCheckResult) return;
    const s = aiCheckResult.suggestions;
    if (approvedFields.hook && s.hook) setHook(s.hook);
    if (approvedFields.script_body && s.script_body)
      setScriptBody(s.script_body);
    if (approvedFields.caption && s.caption) setCaption(s.caption);
    if (approvedFields.visual_notes && s.visual_notes)
      setVisualNotes(s.visual_notes);
    setAiCheckResult(null);
  }

  function handleWebpReferenceAttach(
    url: string,
    converted?: ConvertedWebPResult,
  ) {
    if (!url) return;
    setRefError(null);
    setReferences((prev) => [
      ...prev,
      {
        id: makeRefId(),
        type: "image",
        title: converted?.fileName || "Reference Image",
        url,
        created_at: new Date().toISOString(),
      },
    ]);
  }

  function handleAddLinkReference() {
    setRefError(null);
    const trimmedUrl = newRefUrl.trim();
    if (!trimmedUrl) {
      setRefError("Paste a reference link URL first.");
      return;
    }
    const label = newRefTitle.trim() || trimmedUrl;
    setReferences((prev) => [
      ...prev,
      {
        id: makeRefId(),
        type: "link",
        title: label,
        url: trimmedUrl,
        created_at: new Date().toISOString(),
      },
    ]);
    setNewRefTitle("");
    setNewRefUrl("");
  }

  async function handleGenerateAiReference() {
    setRefError(null);
    if (!itemTitle.trim() && !aiPrompt.trim()) {
      setRefError(
        "Enter a Title or AI visual prompt before generating an AI reference.",
      );
      return;
    }

    setIsGeneratingAi(true);
    try {
      const res = await fetch("/api/ai/generate-reference", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandSlug,
          title: itemTitle,
          hook,
          script_body: scriptBody,
          visual_notes: visualNotes,
          customPrompt: aiPrompt,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        dataUrl?: string;
        promptUsed?: string;
        error?: string;
      } | null;

      if (!res.ok || !data?.dataUrl) {
        setRefError(data?.error ?? "Gemini could not generate a visual.");
        return;
      }

      setReferences((prev) => [
        ...prev,
        {
          id: makeRefId(),
          type: "ai_visual",
          title: aiPrompt.trim() || `${itemTitle.trim() || "Concept"} Visual`,
          url: data.dataUrl!,
          prompt: data.promptUsed,
          created_at: new Date().toISOString(),
        },
      ]);
      setAiPrompt("");
    } catch {
      setRefError("Network error while generating Gemini visual reference.");
    } finally {
      setIsGeneratingAi(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-2xl max-h-[92vh] rounded-2xl bg-white shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 sm:px-6 py-4 shrink-0 gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <h2 className="text-base sm:text-lg font-semibold text-slate-900">
              {title}
            </h2>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                !isOnline
                  ? "bg-amber-50 text-amber-800 border border-amber-200"
                  : syncStatus === "conflict"
                    ? "bg-rose-50 text-rose-800 border border-rose-200"
                    : syncStatus === "syncing"
                      ? "bg-sky-50 text-sky-700"
                      : syncStatus === "saved_cloud"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-600"
              }`}
            >
              {!isOnline ? (
                <>
                  <CloudOff className="h-3 w-3" />
                  Offline • Saved locally
                </>
              ) : syncStatus === "syncing" ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Syncing...
                </>
              ) : syncStatus === "saved_cloud" ? (
                <>
                  <Cloud className="h-3 w-3" />
                  Saved to cloud
                </>
              ) : syncStatus === "saved_local" ? (
                <>
                  <Cloud className="h-3 w-3" />
                  Draft saved on device
                </>
              ) : (
                <>
                  <Cloud className="h-3 w-3" />
                  Ready
                </>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          action={onSubmit}
          className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4"
        >
          <input type="hidden" name="metadata_json" value={metadataJson} />
          <input
            type="hidden"
            name="expected_updated_at"
            value={expectedUpdatedAt}
          />

          {restoredDraftNotice && (
            <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900 flex flex-wrap items-center justify-between gap-2">
              <span>
                Restored your unsaved local draft from this device.
              </span>
              <button
                type="button"
                onClick={() => {
                  try {
                    window.localStorage.removeItem(draftKey);
                  } catch {
                    // Ignore
                  }
                  setRestoredDraftNotice(false);
                }}
                className="font-semibold underline hover:text-sky-700"
              >
                Dismiss notice
              </button>
            </div>
          )}

          {conflictServerItem && onResolveConflict && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-950 space-y-2.5">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                Concurrent Edit Detected — another team member updated this item while you were editing.
              </div>
              <p className="text-rose-800">
                Latest server title: <strong>{conflictServerItem.title}</strong>{" "}
                ({conflictServerItem.status})
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onResolveConflict("keep_theirs")}
                  className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-semibold text-rose-900 hover:bg-rose-100"
                >
                  Load Teammate&apos;s Latest
                </button>
                <button
                  type="button"
                  onClick={() => onResolveConflict("overwrite_mine")}
                  className="rounded-lg bg-rose-700 px-3 py-1.5 font-semibold text-white hover:bg-rose-600"
                >
                  Overwrite with My Draft
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Title *
            </label>
            <input
              name="title"
              required
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              placeholder="e.g. Why XRF verification proves real zinc biofortification"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Platform
              </label>
              <select
                name="platform"
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {PLATFORM_OPTIONS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Content Type
              </label>
              <select
                name="content_type"
                value={contentType}
                onChange={(e) => setContentType(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {CONTENT_TYPE_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Pipeline Stage
              </label>
              <select
                name="status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ContentStatus)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {PIPELINE_STAGES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Scheduled Date
              </label>
              <DatePickerPopover
                name="scheduled_date"
                value={scheduledDate}
                onChange={setScheduledDate}
                placeholder="Pick publish date..."
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Published / Final Render Link
              </label>
              <input
                type="url"
                name="published_url"
                value={publishedUrl}
                onChange={(e) => setPublishedUrl(e.target.value)}
                placeholder="https://instagram.com/reel/..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Content Pillar / Product
              </label>
              <select
                value={pillar}
                onChange={(e) => setPillar(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">Select pillar...</option>
                {brandPillars.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end pb-1.5">
              <label className="inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs font-semibold text-amber-900 cursor-pointer w-full">
                <input
                  type="checkbox"
                  checked={isWinner}
                  onChange={(e) => setIsWinner(e.target.checked)}
                  className="rounded border-amber-300 text-amber-600 focus:ring-amber-500"
                />
                <Award className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                Mark as Top Performer / Winner Hook
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Hook (First 3 Seconds)
            </label>
            <AutoResizeTextarea
              name="hook"
              minRows={2}
              maxRows={6}
              value={hook}
              onChange={(e) => setHook(e.target.value)}
              placeholder="Opening hook to stop the scroll..."
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Script Body
            </label>
            <AutoResizeTextarea
              name="script_body"
              minRows={4}
              maxRows={16}
              value={scriptBody}
              onChange={(e) => setScriptBody(e.target.value)}
              placeholder="Scene-by-scene spoken script (seed/soil level biofortified, XRF lab-verified)..."
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Post Caption
            </label>
            <AutoResizeTextarea
              name="caption"
              minRows={3}
              maxRows={10}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write engaging post caption & CTA..."
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {/* One-Click Brand Compliance Gate + AI Grammar/Fact Check */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Brand Compliance &amp; AI Script Review
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {aiEnabled && (
                  <button
                    type="button"
                    disabled={aiCheckLoading}
                    onClick={() => void handleRunAiCheck()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 transition"
                  >
                    {aiCheckLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="h-3.5 w-3.5" />
                    )}
                    {aiCheckLoading ? "Checking..." : "AI Check & Improve"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRunCompliance}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 transition"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Run Compliance Check
                </button>
              </div>
            </div>

            {aiCheckError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800">
                {aiCheckError}
              </div>
            )}

            {aiCheckResult && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs text-slate-800 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-indigo-950">
                      AI Script Review (Review Before Applying)
                    </p>
                    <p className="text-slate-700 mt-0.5">
                      {aiCheckResult.summary}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAiCheckResult(null)}
                    className="text-slate-400 hover:text-slate-700 p-1"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {aiCheckResult.grammarFixes.length > 0 && (
                  <div>
                    <p className="font-semibold text-slate-900 mb-1">
                      Grammar &amp; Clarity Notes:
                    </p>
                    <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                      {aiCheckResult.grammarFixes.map((note, idx) => (
                        <li key={idx}>{note}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {aiCheckResult.factChecks.length > 0 && (
                  <div>
                    <p className="font-semibold text-slate-900 mb-1">
                      Brand Facts &amp; Claim Checks:
                    </p>
                    <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                      {aiCheckResult.factChecks.map((note, idx) => (
                        <li key={idx}>{note}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {(aiCheckResult.suggestions.hook ||
                  aiCheckResult.suggestions.script_body ||
                  aiCheckResult.suggestions.caption ||
                  aiCheckResult.suggestions.visual_notes) && (
                  <div className="space-y-2 pt-1">
                    <p className="font-semibold text-indigo-950">
                      Select suggested improvements to apply:
                    </p>
                    {(
                      [
                        {
                          key: "hook",
                          label: "Hook",
                          val: aiCheckResult.suggestions.hook,
                        },
                        {
                          key: "script_body",
                          label: "Script Body",
                          val: aiCheckResult.suggestions.script_body,
                        },
                        {
                          key: "caption",
                          label: "Post Caption",
                          val: aiCheckResult.suggestions.caption,
                        },
                        {
                          key: "visual_notes",
                          label: "Visual Notes",
                          val: aiCheckResult.suggestions.visual_notes,
                        },
                      ] as const
                    )
                      .filter((f) => Boolean(f.val))
                      .map((f) => (
                        <label
                          key={f.key}
                          className="flex items-start gap-2 rounded-lg border border-indigo-200 bg-white p-2.5 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(approvedFields[f.key])}
                            onChange={(e) =>
                              setApprovedFields((prev) => ({
                                ...prev,
                                [f.key]: e.target.checked,
                              }))
                            }
                            className="mt-0.5 rounded border-indigo-300 text-indigo-600"
                          />
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-900 block">
                              Suggested {f.label}
                            </span>
                            <span className="text-slate-600 whitespace-pre-wrap">
                              {f.val}
                            </span>
                          </div>
                        </label>
                      ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setAiCheckResult(null)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Keep My Original
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyAiSuggestions}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 font-semibold text-white hover:bg-indigo-500"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Apply Approved Changes
                  </button>
                </div>
              </div>
            )}

            {complianceResult && (
              <div
                className={`rounded-lg border p-2.5 text-xs ${
                  complianceResult.status === "PASS"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-amber-300 bg-amber-50 text-amber-950"
                }`}
              >
                {complianceResult.status === "PASS" ? (
                  <p className="inline-flex items-center gap-1.5 font-semibold">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    PASS — Ready for client review (biofortification &amp; XRF compliance clean).
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    <p className="inline-flex items-center gap-1.5 font-semibold text-amber-900">
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                      NEEDS REVISION ({complianceResult.flags.length} flag
                      {complianceResult.flags.length === 1 ? "" : "s"})
                    </p>
                    <ul className="space-y-1 list-disc pl-4">
                      {complianceResult.flags.map((flag, idx) => (
                        <li key={`${flag.phrase}-${idx}`}>
                          <strong>&ldquo;{flag.phrase}&rdquo;:</strong>{" "}
                          {flag.reason} <em>Fix: {flag.suggestion}</em>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Visual / Shoot Notes
            </label>
            <AutoResizeTextarea
              name="visual_notes"
              minRows={2}
              maxRows={8}
              value={visualNotes}
              onChange={(e) => setVisualNotes(e.target.value)}
              placeholder="Kitchen lighting, XRF lab close-up, warm earth tones..."
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {/* References Section */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                References (Photos auto-WebP, Links &amp; AI Visuals)
              </h3>
              <p className="text-[11px] text-slate-500">
                Attach moodboard links, drag-and-drop or tap to upload photos (auto-converted to WebP), or generate a visual frame with Gemini.
              </p>
            </div>

            <ImageDropzone
              value=""
              onChange={handleWebpReferenceAttach}
              showUrlInput={false}
              maxDimension={1024}
              label="Attach Photo Reference (WebP)"
              helperText="Converts any PNG/JPG/GIF/SVG image cleanly to space-saving WebP."
            />

            {refError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {refError}
              </div>
            )}

            {/* Add Link Row */}
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
              <input
                type="text"
                value={newRefTitle}
                onChange={(e) => setNewRefTitle(e.target.value)}
                placeholder="Reference label"
                className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="url"
                value={newRefUrl}
                onChange={(e) => setNewRefUrl(e.target.value)}
                placeholder="https://instagram.com/... or article link"
                className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={handleAddLinkReference}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Link2 className="h-3.5 w-3.5" />
                Add Link
              </button>
            </div>

            {/* Generate AI Reference Row */}
            {aiEnabled && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                <input
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="Optional AI art direction (or leave blank to use Title + Hook)..."
                  className="flex-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={isGeneratingAi}
                  onClick={handleGenerateAiReference}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-emerald-500 disabled:opacity-50 shrink-0"
                >
                  {isGeneratingAi ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                      Generate AI Reference
                    </>
                  )}
                </button>
              </div>
            )}

            {references.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {references.map((ref) => (
                  <div
                    key={ref.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {(ref.type === "image" || ref.type === "ai_visual") && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={ref.url}
                          alt={ref.title}
                          className="h-9 w-9 rounded object-cover shrink-0 bg-slate-100"
                        />
                      )}
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-800 block truncate">
                          {ref.title}
                        </span>
                        <span className="text-[10px] text-slate-500 uppercase">
                          {ref.type === "ai_visual"
                            ? "Gemini AI Visual"
                            : ref.type}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setReferences((prev) =>
                          prev.filter((item) => item.id !== ref.id),
                        )
                      }
                      aria-label={`Remove ${ref.title}`}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 shrink-0"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Editing Stage Google Drive Links */}
          <div
            className={`rounded-xl border p-3.5 space-y-3 ${
              status === "editing"
                ? "border-sky-300 bg-sky-50/60"
                : "border-slate-200 bg-slate-50/50"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                Editing & Delivery Links (Google Drive)
              </h3>
              {status === "editing" && (
                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-800">
                  Active in Editing Stage
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Raw Data Link (Drive)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="url"
                    value={rawDataUrl}
                    onChange={(e) => setRawDataUrl(e.target.value)}
                    placeholder="https://drive.google.com/drive/folders/..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  {rawDataUrl && (
                    <a
                      href={rawDataUrl}
                      target="_blank"
                      rel="noreferrer"
                      title="Open Raw Data Drive Link"
                      className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:text-emerald-700 shrink-0"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Edited Draft (Google Drive)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="url"
                    value={editedDraftUrl}
                    onChange={(e) => setEditedDraftUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  {editedDraftUrl && (
                    <a
                      href={editedDraftUrl}
                      target="_blank"
                      rel="noreferrer"
                      title="Open Edited Draft Drive Link"
                      className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:text-sky-700 shrink-0"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Content Drive Folder URL (optional)
              </label>
              <input
                type="url"
                value={driveFolderUrl}
                onChange={(e) => setDriveFolderUrl(e.target.value)}
                placeholder="https://drive.google.com/drive/folders/..."
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 sticky bottom-0 bg-white pb-1">
            <div>
              {onDelete && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={onDelete}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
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
                Save
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
