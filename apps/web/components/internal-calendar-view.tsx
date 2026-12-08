"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar as CalendarIcon,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Film,
  FolderOpen,
  Sparkles,
  Video,
  X,
} from "lucide-react";
import { updateContentItemAction } from "@/app/(internal)/[brandSlug]/actions";
import { ContentAssetsDisplay } from "@/components/content-assets-display";
import { DatePickerPopover } from "@/components/date-picker-popover";
import { StatusBadge } from "@/components/status-badge";
import { getPlatformLabel } from "@/lib/constants";
import {
  FESTIVAL_CATEGORY_STYLES,
  getFestivalsForDate,
  getFestivalsForMonth,
} from "@/lib/indian-festivals";
import { getContentMetadata, type ContentItem } from "@/types/database";

interface InternalCalendarViewProps {
  brandSlug: string;
  brandName: string;
  items: ContentItem[];
  readOnly?: boolean;
}

function getMonthDays(year: number, monthIndex: number) {
  const firstDay = new Date(year, monthIndex, 1);
  const startWeekday = firstDay.getDay(); // 0=Sun
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: Array<{ dateStr: string | null; dayNumber: number | null }> =
    [];

  for (let i = 0; i < startWeekday; i += 1) {
    cells.push({ dateStr: null, dayNumber: null });
  }

  for (let d = 1; d <= daysInMonth; d += 1) {
    const mm = String(monthIndex + 1).padStart(2, "0");
    const dd = String(d).padStart(2, "0");
    cells.push({ dateStr: `${year}-${mm}-${dd}`, dayNumber: d });
  }

  return cells;
}

export function InternalCalendarView({
  brandSlug,
  brandName,
  items,
  readOnly = false,
}: InternalCalendarViewProps) {
  const now = new Date();
  const [cursor, setCursor] = useState({
    year: now.getFullYear(),
    month: now.getMonth(),
  });
  const [draftDates, setDraftDates] = useState<Record<string, string>>({});
  const [selectedItem, setSelectedItem] = useState<ContentItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const monthLabel = new Date(cursor.year, cursor.month, 1).toLocaleString(
    "en-US",
    { month: "long", year: "numeric" },
  );

  const cells = useMemo(
    () => getMonthDays(cursor.year, cursor.month),
    [cursor.month, cursor.year],
  );

  const monthFestivals = useMemo(
    () => getFestivalsForMonth(cursor.year, cursor.month),
    [cursor.month, cursor.year],
  );

  const itemsByDate = useMemo(() => {
    const map = new Map<string, ContentItem[]>();
    for (const item of items) {
      if (!item.scheduled_date) continue;
      const list = map.get(item.scheduled_date) ?? [];
      list.push(item);
      map.set(item.scheduled_date, list);
    }
    return map;
  }, [items]);

  const mobileAgendaDays = useMemo(() => {
    const prefix = `${cursor.year}-${String(cursor.month + 1).padStart(2, "0")}-`;
    const dateSet = new Set<string>();
    for (const f of monthFestivals) dateSet.add(f.date);
    for (const item of items) {
      if (item.scheduled_date?.startsWith(prefix)) {
        dateSet.add(item.scheduled_date);
      }
    }
    return Array.from(dateSet)
      .sort()
      .map((dateStr) => ({
        dateStr,
        festivals: getFestivalsForDate(dateStr),
        items: itemsByDate.get(dateStr) ?? [],
      }));
  }, [cursor.month, cursor.year, items, itemsByDate, monthFestivals]);

  const unscheduledItems = useMemo(
    () => items.filter((item) => !item.scheduled_date),
    [items],
  );

  function shiftMonth(delta: number) {
    const next = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });
  }

  function handleAssignDate(itemId: string) {
    const nextDate = draftDates[itemId];
    if (!nextDate) return;
    setError(null);
    startTransition(async () => {
      const result = await updateContentItemAction(brandSlug, itemId, {
        scheduled_date: nextDate,
      });
      if (!result.ok) {
        setError(result.error ?? "Could not assign scheduled date.");
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {brandName} — Content Calendar
          </h1>
          <p className="text-sm text-slate-600">
            {readOnly
              ? "View scheduled content, Indian festivals & health days, and preview approved deliverables."
              : "Click any scheduled post to inspect the idea, references, edited draft, or final render link. Includes Indian festivals & health days."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          {readOnly && (
            <Link
              href={`/portal/${brandSlug}/scripts`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-sm transition"
            >
              Review Scripts
              <ArrowRight className="h-3.5 w-3.5 text-emerald-600" />
            </Link>
          )}
          <div className="inline-flex items-center justify-between sm:justify-start gap-2 rounded-xl border border-slate-200 bg-white p-1 shadow-sm flex-1 sm:flex-initial">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="px-3 text-sm font-semibold text-slate-800 min-w-[140px] text-center">
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          </div>
        </div>
      </div>

      {monthFestivals.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200/80 bg-amber-50/40 px-3.5 py-2.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 mr-1">
            <Sparkles className="h-3.5 w-3.5 text-amber-600" />
            {monthLabel} Moments:
          </span>
          {monthFestivals.map((festival) => (
            <span
              key={`${festival.date}-${festival.name}`}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${FESTIVAL_CATEGORY_STYLES[festival.category]}`}
            >
              <span>{festival.date.slice(8)}:</span>
              <span>{festival.name}</span>
            </span>
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Desktop & Tablet Month Grid */}
        <section
          className={`hidden md:block ${
            readOnly ? "lg:col-span-4" : "lg:col-span-3"
          } rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden`}
        >
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-xs font-semibold text-slate-600">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <div key={day} className="py-2.5">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 auto-rows-[minmax(122px,auto)] divide-x divide-y divide-slate-100">
            {cells.map((cell, index) => {
              const dayItems = cell.dateStr
                ? itemsByDate.get(cell.dateStr) ?? []
                : [];
              const dayFestivals = cell.dateStr
                ? getFestivalsForDate(cell.dateStr)
                : [];

              return (
                <div
                  key={cell.dateStr ?? `empty-${index}`}
                  className={`p-1.5 lg:p-2 min-w-0 overflow-hidden ${
                    cell.dayNumber ? "bg-white" : "bg-slate-50/60"
                  }`}
                >
                  {cell.dayNumber && (
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                      <span className="text-xs font-semibold text-slate-500">
                        {cell.dayNumber}
                      </span>
                    </div>
                  )}

                  <div className="space-y-1">
                    {dayFestivals.map((festival) => (
                      <div
                        key={festival.name}
                        title={`${festival.name} (${festival.category})`}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold border truncate ${FESTIVAL_CATEGORY_STYLES[festival.category]}`}
                      >
                        {festival.name}
                      </div>
                    ))}

                    {dayItems.map((item) => {
                      const meta = getContentMetadata(item.metadata);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedItem(item)}
                          className="w-full min-w-0 overflow-hidden text-left rounded-md border border-slate-200 bg-slate-50 hover:border-emerald-400 hover:bg-emerald-50/40 p-1.5 text-xs transition"
                        >
                          <div className="font-medium text-slate-900 line-clamp-1">
                            {item.title}
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-1 min-w-0">
                            <span className="min-w-0 truncate max-w-full">
                              <StatusBadge status={item.status} />
                            </span>
                            {(meta.edited_draft_url || item.published_url) && (
                              <span className="hidden xl:inline text-[10px] text-emerald-700 font-semibold shrink-0">
                                Link
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Mobile Agenda View */}
        <section className="md:hidden space-y-3">
          {mobileAgendaDays.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              No scheduled content or holidays in {monthLabel}.
            </div>
          ) : (
            mobileAgendaDays.map((day) => (
              <div
                key={day.dateStr}
                className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700">
                    {day.dateStr}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {day.festivals.map((festival) => (
                      <span
                        key={festival.name}
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${FESTIVAL_CATEGORY_STYLES[festival.category]}`}
                      >
                        {festival.name}
                      </span>
                    ))}
                  </div>
                </div>

                {day.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedItem(item)}
                    className="w-full text-left rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1.5 hover:border-emerald-400 transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge status={item.status} />
                      <span className="text-[11px] text-slate-500">
                        {getPlatformLabel(item.platform)}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900">
                      {item.title}
                    </p>
                  </button>
                ))}
              </div>
            ))
          )}
        </section>

        {/* Unscheduled Queue (Internal Agency Only) */}
        {!readOnly && (
          <aside className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm h-fit space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-amber-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Unscheduled Queue ({unscheduledItems.length})
            </h2>
          </div>

          {unscheduledItems.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              All active content items have scheduled dates.
            </p>
          ) : (
            <div className="space-y-2.5">
              {unscheduledItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge status={item.status} />
                    <span className="text-[11px] text-slate-500">
                      {getPlatformLabel(item.platform)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedItem(item)}
                    className="text-left text-xs font-semibold text-slate-900 hover:text-emerald-700"
                  >
                    {item.title}
                  </button>
                  <div className="flex items-center gap-1.5">
                    <div className="flex-1 min-w-0">
                      <DatePickerPopover
                        value={draftDates[item.id] ?? ""}
                        onChange={(nextDate) =>
                          setDraftDates((prev) => ({
                            ...prev,
                            [item.id]: nextDate,
                          }))
                        }
                        placeholder="Pick date"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={isPending || !draftDates[item.id]}
                      onClick={() => handleAssignDate(item.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-2 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-40 shrink-0"
                    >
                      <CalendarDays className="h-3.5 w-3.5" />
                      Set
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          </aside>
        )}
      </div>

      {/* Click-to-Inspect Calendar Content Card Modal */}
      {selectedItem && (
        <CalendarDetailModal
          item={selectedItem}
          readOnly={readOnly}
          onClose={() => setSelectedItem(null)}
        />
      )}
    </div>
  );
}

function CalendarDetailModal({
  item,
  readOnly = false,
  onClose,
}: {
  item: ContentItem;
  readOnly?: boolean;
  onClose: () => void;
}) {
  const meta = getContentMetadata(item.metadata);
  const festivals = item.scheduled_date
    ? getFestivalsForDate(item.scheduled_date)
    : [];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] rounded-2xl bg-white shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 shrink-0">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={item.status} />
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                {getPlatformLabel(item.platform)}
              </span>
              {item.scheduled_date && (
                <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                  <CalendarIcon className="h-3.5 w-3.5" />
                  {item.scheduled_date}
                </span>
              )}
              {festivals.map((f) => (
                <span
                  key={f.name}
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${FESTIVAL_CATEGORY_STYLES[f.category]}`}
                >
                  {f.name}
                </span>
              ))}
            </div>
            <h2 className="text-lg font-bold text-slate-900 break-words">
              {item.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close content card"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Highlighted Stage Deliverable Links */}
          <div
            className={`grid grid-cols-1 ${
              readOnly ? "sm:grid-cols-2" : "sm:grid-cols-3"
            } gap-2.5`}
          >
            {!readOnly && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <FolderOpen className="h-3.5 w-3.5 text-amber-600" />
                  Raw Data (Drive)
                </span>
                {meta.raw_data_url ? (
                  <a
                    href={meta.raw_data_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:underline"
                  >
                    Open Raw Footage
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  <p className="text-xs text-slate-400">Not attached yet</p>
                )}
              </div>
            )}

            <div className="rounded-xl border border-purple-200/80 bg-purple-50/50 p-3 space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-purple-700 flex items-center gap-1">
                <Film className="h-3.5 w-3.5 text-purple-600" />
                Edited Draft
              </span>
              {meta.edited_draft_url ? (
                <a
                  href={meta.edited_draft_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-purple-900 hover:underline"
                >
                  Open Edited Draft
                  <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                <p className="text-xs text-slate-400">
                  {item.status === "editing"
                    ? "Awaiting Drive link"
                    : "Pending edit stage"}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800 flex items-center gap-1">
                <Video className="h-3.5 w-3.5 text-emerald-600" />
                Final / Instagram
              </span>
              {item.published_url ? (
                <a
                  href={item.published_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline"
                >
                  View Final Render / Post
                  <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                <p className="text-xs text-slate-400">Not published yet</p>
              )}
            </div>
          </div>

          {item.hook && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Idea &amp; Opening Hook
              </h3>
              <p className="rounded-lg border border-emerald-100 bg-emerald-50/60 p-3 text-sm font-medium text-slate-900">
                {item.hook}
              </p>
            </div>
          )}

          {item.script_body && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Script Body
              </h3>
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-700 bg-slate-50 rounded-lg p-3.5 border border-slate-200/80">
                {item.script_body}
              </pre>
            </div>
          )}

          {item.caption && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Caption
              </h3>
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-800 bg-white rounded-lg p-3 border border-slate-200">
                {item.caption}
              </pre>
            </div>
          )}

          {item.visual_notes && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Visual Notes
              </h3>
              <p className="text-xs leading-relaxed text-slate-600 bg-slate-50 rounded-lg p-3 border border-slate-200/80">
                {item.visual_notes}
              </p>
            </div>
          )}

          <ContentAssetsDisplay
            references={meta.references ?? []}
            rawDataUrl={meta.raw_data_url}
            editedDraftUrl={meta.edited_draft_url}
            publishedUrl={item.published_url}
            isClientView={readOnly}
          />
        </div>
      </div>
    </div>
  );
}
