import { Calendar, ExternalLink, Film } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";
import { requireClientPortalAccess } from "@/lib/auth";
import { CLIENT_VISIBLE_STAGES, getPlatformLabel } from "@/lib/constants";
import {
  FESTIVAL_CATEGORY_STYLES,
  getFestivalsForDate,
} from "@/lib/indian-festivals";
import { createClient } from "@/lib/supabase/server";
import { getContentMetadata, type ContentItem } from "@/types/database";

export const dynamic = "force-dynamic";

interface ClientTrackerPageProps {
  params: Promise<{ brandSlug: string }>;
}

export default async function ClientTrackerPage({
  params,
}: ClientTrackerPageProps) {
  const { brandSlug } = await params;
  const { brand } = await requireClientPortalAccess(brandSlug);
  const supabase = await createClient();

  // Strict multi-tenant isolation + never expose status = 'idea' to client portal.
  const { data: items } = await supabase
    .from("content_items")
    .select("*")
    .eq("brand_id", brand.id)
    .neq("status", "idea")
    .order("scheduled_date", { ascending: true, nullsFirst: false })
    .returns<ContentItem[]>();

  const safeItems = (items ?? []).filter((item) => item.status !== "idea");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          {brand.name} — Live Production Progress
        </h1>
        <p className="text-sm text-slate-600">
          Real-time read-only status across drafting, approval, shoot, edit,
          and scheduled publishing.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        {CLIENT_VISIBLE_STAGES.map((stage) => {
          const count = safeItems.filter(
            (item) => item.status === stage.value,
          ).length;
          return (
            <div
              key={stage.value}
              className="rounded-xl border border-slate-200 bg-white p-3"
            >
              <div className="flex items-center justify-between">
                <span className={`h-2 w-2 rounded-full ${stage.dotClass}`} />
                <span className="text-lg font-bold text-slate-900">{count}</span>
              </div>
              <div className="mt-1 text-xs font-medium text-slate-700 truncate">
                {stage.label}
              </div>
            </div>
          );
        })}
      </div>

      {safeItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-sm font-medium text-slate-800">
            No items in active production yet.
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Approved and in-progress deliverables for {brand.name} will appear
            here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {safeItems.map((item) => {
            const meta = getContentMetadata(item.metadata);
            const festivals = item.scheduled_date
              ? getFestivalsForDate(item.scheduled_date)
              : [];

            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={item.status} />
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                      {getPlatformLabel(item.platform)}
                    </span>
                    {item.scheduled_date && (
                      <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                        <Calendar className="h-3.5 w-3.5" />
                        {item.scheduled_date}
                      </span>
                    )}
                    {festivals.map((f) => (
                      <span
                        key={f.name}
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${FESTIVAL_CATEGORY_STYLES[f.category]}`}
                      >
                        {f.name}
                      </span>
                    ))}
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 break-words">
                    {item.title}
                  </h2>
                  {item.hook && (
                    <p className="text-xs text-slate-600 line-clamp-1">
                      {item.hook}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {meta.edited_draft_url && (
                    <a
                      href={meta.edited_draft_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-800 hover:bg-purple-100"
                    >
                      <Film className="h-3.5 w-3.5" />
                      Edited Draft
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  {item.published_url && (
                    <a
                      href={item.published_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      View Post
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
