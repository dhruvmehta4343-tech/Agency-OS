import { Calendar, ExternalLink, Film } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";
import { Card } from "@/components/ui";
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
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {brand.name} - Live Production Progress
        </h1>
        <p className="text-sm text-ink-muted">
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
            <Card key={stage.value} className="p-3">
              <div className="flex items-center justify-between">
                <span className={`h-2 w-2 rounded-full ${stage.dotClass}`} />
                <span className="text-lg font-bold text-foreground">{count}</span>
              </div>
              <div className="mt-1 text-xs font-medium text-ink-secondary truncate">
                {stage.label}
              </div>
            </Card>
          );
        })}
      </div>

      {safeItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border-subtle bg-card p-12 text-center">
          <p className="text-sm font-medium text-ink-secondary">
            No items in active production yet.
          </p>
          <p className="mt-1 text-xs text-ink-muted">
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
                className="rounded-xl border border-border-subtle bg-card p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={item.status} />
                    <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-ink-secondary">
                      {getPlatformLabel(item.platform)}
                    </span>
                    {item.scheduled_date && (
                      <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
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
                  <h2 className="text-base font-semibold text-foreground break-words">
                    {item.title}
                  </h2>
                  {item.hook && (
                    <p className="text-xs text-ink-muted line-clamp-1">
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
                      className="inline-flex items-center gap-1.5 rounded-lg border border-stage-border-info bg-stage-surface-info px-3 py-1.5 text-xs font-semibold text-stage-ink-info hover:bg-stage-surface-info-strong active:bg-stage-border-info transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stage-focus-info"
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
                      className="inline-flex items-center gap-1.5 rounded-lg border border-stage-border-success bg-stage-surface-success px-3 py-1.5 text-xs font-semibold text-stage-ink-success hover:bg-stage-surface-success-strong active:bg-stage-border-success transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stage-focus-success"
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
