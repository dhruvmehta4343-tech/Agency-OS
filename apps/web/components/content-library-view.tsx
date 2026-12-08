"use client";

import { useMemo, useState, useTransition } from "react";
import {
  Archive,
  Award,
  Calendar,
  ExternalLink,
  Film,
  FolderOpen,
  FolderPlus,
  Loader2,
  Search,
  Sparkles,
  Video,
} from "lucide-react";
import { updateContentItemAction } from "@/app/(internal)/[brandSlug]/actions";
import { ContentAssetsDisplay } from "@/components/content-assets-display";
import { StatusBadge } from "@/components/status-badge";
import { parseBrandComplianceProfile } from "@/lib/compliance";
import { PLATFORM_OPTIONS, getPlatformLabel } from "@/lib/constants";
import { getContentMetadata, type ContentItem } from "@/types/database";

interface ContentLibraryViewProps {
  brandSlug: string;
  brandName: string;
  items: ContentItem[];
  isInternal: boolean;
  googleConnected?: boolean;
  brandSettings?: Record<string, unknown> | null;
}

export function ContentLibraryView({
  brandSlug,
  brandName,
  items,
  isInternal,
  googleConnected = false,
  brandSettings,
}: ContentLibraryViewProps) {
  // This brand's own pillars, plus any pillar already tagged on its items.
  const { pillars: brandPillars } = useMemo(() => {
    const { pillars } = parseBrandComplianceProfile(brandSettings);
    const tagged = items
      .map((item) => getContentMetadata(item.metadata).pillar)
      .filter((p): p is string => typeof p === "string" && p.length > 0);
    return { pillars: Array.from(new Set([...pillars, ...tagged])) };
  }, [brandSettings, items]);

  const [query, setQuery] = useState("");
  const [pillarFilter, setPillarFilter] = useState<string>("all");
  const [platformFilter, setPlatformFilter] = useState<string>("all");
  const [winnersOnly, setWinnersOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creatingDriveForId, setCreatingDriveForId] = useState<string | null>(
    null,
  );
  const [isPending, startTransition] = useTransition();

  const libraryItems = useMemo(() => {
    return items.filter((item) => {
      const meta = getContentMetadata(item.metadata);
      return (
        item.status === "published" ||
        item.status === "scheduled" ||
        Boolean(item.published_url) ||
        Boolean(meta.edited_draft_url) ||
        Boolean(meta.drive_folder_url)
      );
    });
  }, [items]);

  const winnerCount = useMemo(
    () =>
      libraryItems.filter((i) => getContentMetadata(i.metadata).is_winner)
        .length,
    [libraryItems],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return libraryItems.filter((item) => {
      const meta = getContentMetadata(item.metadata);
      if (winnersOnly && !meta.is_winner) return false;
      if (pillarFilter !== "all" && meta.pillar !== pillarFilter) return false;
      if (platformFilter !== "all" && item.platform !== platformFilter)
        return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.hook ?? "").toLowerCase().includes(q) ||
        (item.caption ?? "").toLowerCase().includes(q) ||
        (meta.pillar ?? "").toLowerCase().includes(q)
      );
    });
  }, [libraryItems, pillarFilter, platformFilter, query, winnersOnly]);

  function handleToggleWinner(item: ContentItem) {
    if (!isInternal) return;
    const meta = getContentMetadata(item.metadata);
    setError(null);
    startTransition(async () => {
      const res = await updateContentItemAction(brandSlug, item.id, {
        metadata: { is_winner: !meta.is_winner },
      });
      if (!res.ok) {
        setError(res.error ?? "Failed to update winner tag.");
      }
    });
  }

  function handlePillarChange(item: ContentItem, nextPillar: string) {
    if (!isInternal) return;
    setError(null);
    startTransition(async () => {
      const res = await updateContentItemAction(brandSlug, item.id, {
        metadata: { pillar: nextPillar || null },
      });
      if (!res.ok) {
        setError(res.error ?? "Failed to update pillar.");
      }
    });
  }

  async function handleCreateDriveFolder(item: ContentItem) {
    setError(null);
    setCreatingDriveForId(item.id);
    try {
      const res = await fetch("/api/integrations/google/drive-folder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandSlug,
          contentId: item.id,
          title: item.title,
          scheduledDate: item.scheduled_date,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        setError(data?.error ?? "Unable to create Google Drive folder.");
        return;
      }
      window.location.reload();
    } catch {
      setError("Network error creating Google Drive folder.");
    } finally {
      setCreatingDriveForId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {brandName} — Content Library
          </h1>
          <p className="text-sm text-slate-600">
            Searchable archive of published Reels, edited Drive drafts, winning
            hooks, and product pillars.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700">
            {libraryItems.length} Archived Assets
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 font-semibold text-amber-800">
            <Award className="h-3.5 w-3.5" />
            {winnerCount} Top Performers
          </span>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col md:flex-row md:items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="relative flex-1 min-w-0">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search library by title, hook, caption, or product..."
            className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={pillarFilter}
            onChange={(e) => setPillarFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-700"
          >
            <option value="all">All Pillars</option>
            {brandPillars.map((p) => (
              <option key={p} value={p}>
                {p}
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

          <button
            type="button"
            onClick={() => setWinnersOnly((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              winnersOnly
                ? "border-amber-400 bg-amber-50 text-amber-900"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Award className="h-3.5 w-3.5" />
            Winners Only
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Archive className="h-8 w-8 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-800">
            No archived deliverables match this filter.
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Items appear here automatically as they gain Edited Draft links,
            scheduled slots, or Published URLs.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((item) => {
            const meta = getContentMetadata(item.metadata);
            const isGeneratingDrive = creatingDriveForId === item.id;

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={item.status} />
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {getPlatformLabel(item.platform)}
                      </span>
                      {meta.pillar && (
                        <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          {meta.pillar}
                        </span>
                      )}
                      {meta.is_winner && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-300 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                          <Sparkles className="h-3 w-3 text-amber-600" />
                          Winner Hook
                        </span>
                      )}
                    </div>

                    {item.scheduled_date && (
                      <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                        <Calendar className="h-3.5 w-3.5" />
                        {item.scheduled_date}
                      </span>
                    )}
                  </div>

                  <h2 className="text-base font-bold text-slate-900 break-words">
                    {item.title}
                  </h2>

                  {item.hook && (
                    <p className="text-xs text-slate-700 bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                      <strong className="text-slate-900">Hook:</strong>{" "}
                      {item.hook}
                    </p>
                  )}

                  {meta.performance_note && (
                    <p className="text-xs text-emerald-800 bg-emerald-50/70 rounded-lg px-2.5 py-1.5 border border-emerald-100">
                      <strong>Performance:</strong> {meta.performance_note}
                    </p>
                  )}

                  <ContentAssetsDisplay
                    references={meta.references ?? []}
                    rawDataUrl={meta.raw_data_url}
                    editedDraftUrl={meta.edited_draft_url}
                    publishedUrl={item.published_url}
                    isClientView={!isInternal}
                    compact
                  />
                </div>

                {/* Drive Folder & Internal Tagging Controls */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {meta.drive_folder_url && (
                      <a
                        href={meta.drive_folder_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        Drive Folder
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}

                    {isInternal && !meta.drive_folder_url && (
                      <button
                        type="button"
                        disabled={!googleConnected || isGeneratingDrive}
                        onClick={() => handleCreateDriveFolder(item)}
                        title={
                          googleConnected
                            ? "Create /TAThouse/{Brand}/{YYYY-MM}/{Title} folder in Google Drive"
                            : "Connect Google Workspace in Integrations to auto-create Drive folders"
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                      >
                        {isGeneratingDrive ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <FolderPlus className="h-3.5 w-3.5 text-sky-600" />
                        )}
                        {googleConnected
                          ? "Create Drive Folder"
                          : "Connect Drive to Auto-Organize"}
                      </button>
                    )}

                    {!meta.drive_folder_url &&
                      !item.published_url &&
                      !meta.edited_draft_url && (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                          <Film className="h-3.5 w-3.5" />
                          Awaiting media links
                        </span>
                      )}

                    {item.published_url && (
                      <a
                        href={item.published_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                      >
                        <Video className="h-3.5 w-3.5" />
                        Live Post
                      </a>
                    )}
                  </div>

                  {isInternal && (
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Pillar for ${item.title}`}
                        disabled={isPending}
                        value={meta.pillar ?? ""}
                        onChange={(e) =>
                          handlePillarChange(item, e.target.value)
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
                      >
                        <option value="">Set Pillar...</option>
                        {brandPillars.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleToggleWinner(item)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                          meta.is_winner
                            ? "border-amber-400 bg-amber-100 text-amber-900"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <Award className="h-3.5 w-3.5" />
                        {meta.is_winner ? "Winner" : "Mark Winner"}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
