"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireAgencyAccess } from "@/lib/auth";
import {
  sendReportEmailDigest,
  syncContentToGoogleCalendar,
} from "@/lib/integrations/google-workspace";
import { recordActivityNotification } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";
import { PIPELINE_STAGES } from "@/lib/constants";
import type {
  ContentItem,
  ContentMetadata,
  ContentStatus,
  IntegrationProvider,
  ReportType,
} from "@/types/database";

export interface ActionResult {
  ok: boolean;
  error?: string;
  conflict?: boolean;
  updatedAt?: string;
  serverItem?: ContentItem;
}

function revalidateBrandRoutes(brandSlug: string) {
  revalidatePath(`/${brandSlug}/tracker`);
  revalidatePath(`/${brandSlug}/calendar`);
  revalidatePath(`/${brandSlug}/library`);
  revalidatePath(`/${brandSlug}/reports`);
  revalidatePath(`/${brandSlug}/integrations`);
  revalidatePath(`/portal/${brandSlug}/scripts`);
  revalidatePath(`/portal/${brandSlug}/tracker`);
  revalidatePath(`/portal/${brandSlug}/library`);
  revalidatePath(`/portal/${brandSlug}/reports`);
}

function parseMetadataField(raw: FormDataEntryValue | null): ContentMetadata {
  if (typeof raw !== "string" || !raw.trim()) {
    return {};
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as ContentMetadata;
    }
  } catch {
    // Ignore malformed metadata JSON
  }
  return {};
}

export async function createContentItemAction(
  brandSlug: string,
  formData: FormData,
): Promise<ActionResult> {
  const { brand, context } = await requireAgencyAccess(brandSlug);
  const title = String(formData.get("title") ?? "").trim();
  if (!title) {
    return { ok: false, error: "Title is required." };
  }

  const platform = String(formData.get("platform") ?? "instagram_reel").trim();
  const contentType = String(
    formData.get("content_type") ?? "short_video",
  ).trim();
  const status = (String(formData.get("status") ?? "idea").trim() ||
    "idea") as ContentStatus;
  const hook = String(formData.get("hook") ?? "").trim() || null;
  const scriptBody = String(formData.get("script_body") ?? "").trim() || null;
  const caption = String(formData.get("caption") ?? "").trim() || null;
  const visualNotes = String(formData.get("visual_notes") ?? "").trim() || null;
  const scheduledDate =
    String(formData.get("scheduled_date") ?? "").trim() || null;
  const publishedUrl =
    String(formData.get("published_url") ?? "").trim() || null;
  const metadata = parseMetadataField(formData.get("metadata_json"));

  const supabase = await createClient();
  const { data: created, error } = await supabase
    .from("content_items")
    .insert({
      brand_id: brand.id,
      title,
      platform,
      content_type: contentType,
      status,
      hook,
      script_body: scriptBody,
      caption,
      visual_notes: visualNotes,
      scheduled_date: scheduledDate,
      published_url: publishedUrl,
      metadata,
      created_by: context.userId,
    })
    .select("id, title, platform, status, hook, scheduled_date, metadata")
    .single<
      Pick<
        ContentItem,
        "id" | "title" | "platform" | "status" | "hook" | "scheduled_date" | "metadata"
      >
    >();

  if (error) {
    return { ok: false, error: error.message };
  }

  if (created?.scheduled_date) {
    await syncContentToGoogleCalendar({
      brandId: brand.id,
      brandName: brand.name,
      item: created,
    }).catch(() => null);
  }

  await recordActivityNotification({
    brandId: brand.id,
    actorId: context.userId,
    actorEmail: context.email,
    eventType: "content_created",
    title: `Created content: ${title}`,
    description: `${brand.name} • ${platform} (${status.replace(/_/g, " ")})`,
    metadata: { contentItemId: created?.id ?? null, brandSlug },
  });

  revalidateBrandRoutes(brandSlug);
  return { ok: true };
}

export async function updateContentItemAction(
  brandSlug: string,
  itemId: string,
  updates: {
    title?: string;
    platform?: string;
    content_type?: string;
    status?: ContentStatus;
    hook?: string | null;
    script_body?: string | null;
    caption?: string | null;
    visual_notes?: string | null;
    scheduled_date?: string | null;
    published_url?: string | null;
    metadata?: ContentMetadata;
    expected_updated_at?: string;
  },
): Promise<ActionResult> {
  const { brand, context } = await requireAgencyAccess(brandSlug);
  const supabase = await createClient();

  const { expected_updated_at, ...cleanUpdates } = updates;

  // Optimistic Concurrency Control: prevent silent overwrite when multiple team members edit simultaneously
  if (expected_updated_at) {
    const { data: currentRow } = await supabase
      .from("content_items")
      .select("*")
      .eq("id", itemId)
      .eq("brand_id", brand.id)
      .maybeSingle<ContentItem>();

    if (
      currentRow &&
      currentRow.updated_at &&
      currentRow.updated_at !== expected_updated_at
    ) {
      return {
        ok: false,
        conflict: true,
        error:
          "Another team member saved newer edits to this item while you were editing.",
        updatedAt: currentRow.updated_at,
        serverItem: currentRow,
      };
    }
  }

  let payload: Record<string, unknown> = { ...cleanUpdates };
  if (cleanUpdates.metadata) {
    const { data: current } = await supabase
      .from("content_items")
      .select("metadata")
      .eq("id", itemId)
      .eq("brand_id", brand.id)
      .maybeSingle<{ metadata: Record<string, unknown> }>();

    payload = {
      ...cleanUpdates,
      metadata: {
        ...(current?.metadata ?? {}),
        ...cleanUpdates.metadata,
      },
    };
  }

  const { data: updated, error } = await supabase
    .from("content_items")
    .update(payload)
    .eq("id", itemId)
    .eq("brand_id", brand.id)
    .select(
      "id, title, platform, status, hook, scheduled_date, metadata, updated_at",
    )
    .single<
      Pick<
        ContentItem,
        | "id"
        | "title"
        | "platform"
        | "status"
        | "hook"
        | "scheduled_date"
        | "metadata"
        | "updated_at"
      >
    >();

  if (error) {
    return { ok: false, error: error.message };
  }

  if (updated?.scheduled_date && cleanUpdates.scheduled_date !== undefined) {
    await syncContentToGoogleCalendar({
      brandId: brand.id,
      brandName: brand.name,
      item: updated,
    }).catch(() => null);
  }

  await recordActivityNotification({
    brandId: brand.id,
    actorId: context.userId,
    actorEmail: context.email,
    eventType: "content_updated",
    title: `Updated content: ${updated?.title ?? itemId}`,
    description: cleanUpdates.status
      ? `${brand.name} moved stage to ${cleanUpdates.status.replace(/_/g, " ")}`
      : `${brand.name} content details updated`,
    metadata: {
      contentItemId: itemId,
      brandSlug,
      status: cleanUpdates.status ?? null,
    },
  });

  revalidateBrandRoutes(brandSlug);
  return { ok: true, updatedAt: updated?.updated_at };
}

export async function deleteContentItemAction(
  brandSlug: string,
  itemId: string,
): Promise<ActionResult> {
  const { brand, context } = await requireAgencyAccess(brandSlug);
  const supabase = await createClient();

  const { error } = await supabase
    .from("content_items")
    .delete()
    .eq("id", itemId)
    .eq("brand_id", brand.id);

  if (error) {
    return { ok: false, error: error.message };
  }

  await recordActivityNotification({
    brandId: brand.id,
    actorId: context.userId,
    actorEmail: context.email,
    eventType: "content_deleted",
    title: "Deleted content item",
    description: `${brand.name} (${itemId.slice(0, 8)})`,
    metadata: { contentItemId: itemId, brandSlug },
  });

  revalidateBrandRoutes(brandSlug);
  return { ok: true };
}

export async function createReportAction(
  brandSlug: string,
  formData: FormData,
): Promise<ActionResult> {
  const { brand, context } = await requireAgencyAccess(brandSlug);
  const title = String(formData.get("title") ?? "").trim();
  const contentMarkdown = String(
    formData.get("content_markdown") ?? "",
  ).trim();

  if (!title || !contentMarkdown) {
    return {
      ok: false,
      error: "Both report title and markdown content are required.",
    };
  }

  const reportType = (String(
    formData.get("report_type") ?? "weekly_research",
  ).trim() || "weekly_research") as ReportType;
  const periodStart =
    String(formData.get("period_start") ?? "").trim() || null;
  const periodEnd = String(formData.get("period_end") ?? "").trim() || null;
  const summary = String(formData.get("summary") ?? "").trim() || null;
  const isClientVisible = formData.get("is_client_visible") === "on";

  let metrics: Record<string, unknown> = {};
  const rawMetrics = String(formData.get("metrics_json") ?? "").trim();
  if (rawMetrics) {
    try {
      const parsed = JSON.parse(rawMetrics);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        metrics = parsed as Record<string, unknown>;
      }
    } catch {
      return { ok: false, error: "Metrics JSON must be a valid JSON object." };
    }
  }

  const supabase = await createClient();
  const { error } = await supabase.from("reports").insert({
    brand_id: brand.id,
    report_type: reportType,
    title,
    period_start: periodStart,
    period_end: periodEnd,
    summary,
    content_markdown: contentMarkdown,
    metrics,
    is_client_visible: isClientVisible,
    created_by: context.userId,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  if (isClientVisible) {
    await sendReportEmailDigest({
      brandId: brand.id,
      brandName: brand.name,
      brandSlug: brand.slug,
      report: {
        title,
        report_type: reportType,
        summary,
        content_markdown: contentMarkdown,
      },
    }).catch(() => null);
  }

  await recordActivityNotification({
    brandId: brand.id,
    actorId: context.userId,
    actorEmail: context.email,
    eventType: "report_published",
    title: `Report saved: ${title}`,
    description: `${brand.name} • ${reportType.replace(/_/g, " ")}${isClientVisible ? " (Client Visible)" : ""}`,
    metadata: { brandSlug, reportType, isClientVisible },
  });

  revalidateBrandRoutes(brandSlug);
  return { ok: true };
}

export async function toggleReportVisibilityAction(
  brandSlug: string,
  reportId: string,
  isClientVisible: boolean,
): Promise<ActionResult> {
  const { brand } = await requireAgencyAccess(brandSlug);
  const supabase = await createClient();

  const { error } = await supabase
    .from("reports")
    .update({ is_client_visible: isClientVisible })
    .eq("id", reportId)
    .eq("brand_id", brand.id);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidateBrandRoutes(brandSlug);
  return { ok: true };
}

export async function saveIntegrationConfigAction(
  brandSlug: string,
  provider: IntegrationProvider,
  config: Record<string, unknown>,
  accessTokenOverride?: string | null,
): Promise<ActionResult> {
  const { brand, context } = await requireAgencyAccess(brandSlug);
  const supabase = await createClient();

  const { data: existing } = await supabase
    .from("brand_integrations")
    .select("status, tokens")
    .eq("brand_id", brand.id)
    .eq("provider", provider)
    .maybeSingle<{ status: string; tokens: Record<string, unknown> }>();

  const nextTokens = accessTokenOverride?.trim()
    ? { ...(existing?.tokens ?? {}), access_token: accessTokenOverride.trim() }
    : (existing?.tokens ?? {});

  const nextStatus =
    provider === "meta" &&
    Boolean((nextTokens as { access_token?: string }).access_token) &&
    Boolean(config.ig_business_account_id)
      ? "connected"
      : existing?.status ?? "disconnected";

  const { error } = await supabase.from("brand_integrations").upsert(
    {
      brand_id: brand.id,
      provider,
      status: nextStatus,
      config,
      tokens: nextTokens,
      updated_by: context.userId,
    },
    { onConflict: "brand_id,provider" },
  );

  if (error) {
    return { ok: false, error: error.message };
  }

  await recordActivityNotification({
    brandId: brand.id,
    actorId: context.userId,
    actorEmail: context.email,
    eventType: "integration_updated",
    title: `Updated ${provider.replace(/_/g, " ")} settings`,
    description: `${brand.name} integration configuration saved.`,
    metadata: { brandSlug, provider },
  });

  revalidateBrandRoutes(brandSlug);
  return { ok: true };
}

export interface BulkActionResult {
  ok: boolean;
  count?: number;
  error?: string;
}

export async function bulkUpdateContentStatusAction(
  brandSlug: string,
  itemIds: string[],
  nextStatus: ContentStatus,
): Promise<BulkActionResult> {
  if (!itemIds || itemIds.length === 0) {
    return { ok: true, count: 0 };
  }
  const { brand, context } = await requireAgencyAccess(brandSlug);
  const supabase = await createClient();

  const { error } = await supabase
    .from("content_items")
    .update({
      status: nextStatus,
      updated_at: new Date().toISOString(),
    })
    .eq("brand_id", brand.id)
    .in("id", itemIds);

  if (error) {
    return { ok: false, error: error.message };
  }

  const stageMeta = PIPELINE_STAGES.find((s) => s.value === nextStatus);
  await recordActivityNotification({
    brandId: brand.id,
    actorId: context.userId,
    actorEmail: context.email,
    eventType: "content_updated",
    title: `Bulk updated ${itemIds.length} scripts`,
    description: `${brand.name} moved ${itemIds.length} items to ${stageMeta?.label ?? nextStatus}.`,
    metadata: { itemIds, brandSlug, nextStatus },
  });

  revalidateBrandRoutes(brandSlug);
  return { ok: true, count: itemIds.length };
}

export async function bulkDeleteContentItemsAction(
  brandSlug: string,
  itemIds: string[],
): Promise<BulkActionResult> {
  if (!itemIds || itemIds.length === 0) {
    return { ok: true, count: 0 };
  }
  const { brand, context } = await requireAgencyAccess(brandSlug);
  const supabase = await createClient();

  const { error } = await supabase
    .from("content_items")
    .delete()
    .eq("brand_id", brand.id)
    .in("id", itemIds);

  if (error) {
    return { ok: false, error: error.message };
  }

  await recordActivityNotification({
    brandId: brand.id,
    actorId: context.userId,
    actorEmail: context.email,
    eventType: "content_deleted",
    title:
      itemIds.length === 1
        ? "Deleted 1 script"
        : `Bulk deleted ${itemIds.length} scripts`,
    description:
      itemIds.length === 1
        ? `${brand.name} deleted 1 content item.`
        : `${brand.name} deleted ${itemIds.length} content items.`,
    metadata: { itemIds, brandSlug },
  });

  revalidateBrandRoutes(brandSlug);
  return { ok: true, count: itemIds.length };
}
