"use server";

import { revalidatePath } from "next/cache";
import { requireAgencyAccess } from "@/lib/auth";
import {
  sendReportEmailDigest,
  syncContentToGoogleCalendar,
} from "@/lib/integrations/google-workspace";
import { createClient } from "@/lib/supabase/server";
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
  },
): Promise<ActionResult> {
  const { brand } = await requireAgencyAccess(brandSlug);
  const supabase = await createClient();

  let payload: Record<string, unknown> = { ...updates };
  if (updates.metadata) {
    const { data: current } = await supabase
      .from("content_items")
      .select("metadata")
      .eq("id", itemId)
      .eq("brand_id", brand.id)
      .maybeSingle<{ metadata: Record<string, unknown> }>();

    payload = {
      ...updates,
      metadata: {
        ...(current?.metadata ?? {}),
        ...updates.metadata,
      },
    };
  }

  const { data: updated, error } = await supabase
    .from("content_items")
    .update(payload)
    .eq("id", itemId)
    .eq("brand_id", brand.id)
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

  if (updated?.scheduled_date && updates.scheduled_date !== undefined) {
    await syncContentToGoogleCalendar({
      brandId: brand.id,
      brandName: brand.name,
      item: updated,
    }).catch(() => null);
  }

  revalidateBrandRoutes(brandSlug);
  return { ok: true };
}

export async function deleteContentItemAction(
  brandSlug: string,
  itemId: string,
): Promise<ActionResult> {
  const { brand } = await requireAgencyAccess(brandSlug);
  const supabase = await createClient();

  const { error } = await supabase
    .from("content_items")
    .delete()
    .eq("id", itemId)
    .eq("brand_id", brand.id);

  if (error) {
    return { ok: false, error: error.message };
  }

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

  revalidateBrandRoutes(brandSlug);
  return { ok: true };
}
