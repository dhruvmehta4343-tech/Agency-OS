import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSessionContext, isAgencyRole } from "@/lib/auth";
import {
  asLimitedInt,
  buildChatErrorResponse,
  executeSearchBrandDocs,
  fetchBrandDocsSnapshot,
  fetchChatHistory,
  insertChatMessage,
  normalizeOptionalString,
  SEARCH_BRAND_DOCS_TOOL,
  VALID_CONTENT_STATUSES,
  VALID_REPORT_TYPES,
} from "@/lib/chat-tools";
import {
  buildBrandSystemPrompt,
  runGeminiToolLoop,
  type GeminiFunctionTool,
  type ToolExecutionOutcome,
} from "@/lib/gemini";
import {
  parseBrandComplianceProfile,
  runBrandComplianceCheck,
} from "@/lib/compliance";
import { recordActivityNotification } from "@/lib/notifications";
import { getBrandDocsCached, parseBrandAISettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import type { Brand, ContentStatus, ReportType } from "@/types/database";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const INTERNAL_TOOLS: GeminiFunctionTool[] = [
  {
    type: "function",
    name: "add_content_item",
    description:
      "Create a new social media content item (script/draft/calendar entry) in Supabase for the active brand.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Short descriptive title." },
        platform: {
          type: "string",
          description:
            "Target platform slug (e.g. instagram_reel, instagram_carousel, youtube_short, linkedin, whatsapp).",
        },
        content_type: {
          type: "string",
          description: "Content format (e.g. reel_script, carousel, static, short).",
        },
        status: {
          type: "string",
          enum: [
            "idea",
            "drafting",
            "client_review",
            "approved",
            "shooting",
            "editing",
            "scheduled",
            "published",
          ],
          description: "Pipeline stage; defaults to 'drafting'.",
        },
        scheduled_date: {
          type: "string",
          description: "Optional ISO date YYYY-MM-DD.",
        },
        hook: { type: "string", description: "Opening 3-second hook line." },
        script_body: {
          type: "string",
          description: "Full script scenes/dialogue/voiceover.",
        },
        caption: {
          type: "string",
          description: "Post caption following brand voice & compliance rules.",
        },
        visual_notes: {
          type: "string",
          description: "Optional visual framing or shoot instructions.",
        },
      },
      required: ["title", "platform"],
    },
  },
  {
    type: "function",
    name: "update_content_status",
    description:
      "Update the pipeline status (and optional client feedback or scheduled_date) of an existing content item belonging to the active brand.",
    parameters: {
      type: "object",
      properties: {
        content_id: {
          type: "string",
          description: "UUID of the content_items row (preferred if known).",
        },
        title_query: {
          type: "string",
          description: "Partial title lookup if content_id is not known.",
        },
        status: {
          type: "string",
          enum: [
            "idea",
            "drafting",
            "client_review",
            "approved",
            "shooting",
            "editing",
            "scheduled",
            "published",
          ],
          description: "Target pipeline stage.",
        },
        client_feedback: {
          type: "string",
          description: "Optional feedback or revision note.",
        },
        scheduled_date: {
          type: "string",
          description: "Optional updated YYYY-MM-DD date.",
        },
      },
      required: ["status"],
    },
  },
  {
    type: "function",
    name: "get_calendar",
    description:
      "Fetch scheduled and pipeline content items for the active brand, including all internal stages ('idea' through 'published').",
    parameters: {
      type: "object",
      properties: {
        start_date: {
          type: "string",
          description: "Optional YYYY-MM-DD lower bound on scheduled_date.",
        },
        end_date: {
          type: "string",
          description: "Optional YYYY-MM-DD upper bound on scheduled_date.",
        },
        status: {
          type: "string",
          enum: [
            "idea",
            "drafting",
            "client_review",
            "approved",
            "shooting",
            "editing",
            "scheduled",
            "published",
          ],
          description: "Optional pipeline status filter.",
        },
        platform: {
          type: "string",
          description: "Optional platform filter (e.g. instagram_reel).",
        },
        limit: {
          type: "integer",
          description: "Maximum items to return (default 15, max 30).",
        },
      },
    },
  },
  {
    type: "function",
    name: "get_latest_report",
    description:
      "Retrieve the latest research or performance analytics reports for the active brand.",
    parameters: {
      type: "object",
      properties: {
        report_type: {
          type: "string",
          enum: ["weekly_research", "weekly_analytics", "campaign", "audit", "all"],
          description: "Type of report to fetch; defaults to 'all'.",
        },
        limit: {
          type: "integer",
          description: "Number of recent reports to return (default 3, max 10).",
        },
      },
    },
  },
  SEARCH_BRAND_DOCS_TOOL,
];

async function resolveAgencyAndBrand(brandSlug: string | null) {
  const context = await getSessionContext();
  if (!context) {
    return {
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (!context.profile || !isAgencyRole(context.profile.role)) {
    return {
      error: NextResponse.json(
        { error: "Forbidden: internal agency access required." },
        { status: 403 },
      ),
    };
  }

  const slug = brandSlug?.trim();
  if (!slug) {
    return {
      error: NextResponse.json(
        { error: "brandSlug is required." },
        { status: 400 },
      ),
    };
  }

  const supabase = await createClient();
  const { data: brand, error: brandError } = await supabase
    .from("brands")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();

  if (brandError) {
    return {
      error: NextResponse.json({ error: brandError.message }, { status: 500 }),
    };
  }
  if (!brand) {
    return {
      error: NextResponse.json(
        { error: `Brand '${slug}' not found.` },
        { status: 404 },
      ),
    };
  }

  return { context, supabase, brand: brand as Brand };
}

async function executeInternalTool(
  supabase: SupabaseClient,
  brand: Brand,
  userId: string,
  name: string,
  args: Record<string, unknown>,
): Promise<ToolExecutionOutcome> {
  switch (name) {
    case "add_content_item": {
      const title = normalizeOptionalString(args.title);
      const platform = normalizeOptionalString(args.platform) ?? "instagram_reel";
      if (!title) {
        return {
          ok: false,
          result: { error: "title is required to create a content item." },
          summary: "Rejected add_content_item: missing title",
        };
      }

      const contentType =
        normalizeOptionalString(args.content_type) ??
        normalizeOptionalString(args.format) ??
        "reel_script";
      const rawStatus = normalizeOptionalString(args.status) ?? "drafting";
      const status: ContentStatus = VALID_CONTENT_STATUSES.has(
        rawStatus as ContentStatus,
      )
        ? (rawStatus as ContentStatus)
        : "drafting";

      const hook = normalizeOptionalString(args.hook);
      const scriptBody =
        normalizeOptionalString(args.script_body) ??
        normalizeOptionalString(args.script);
      const caption = normalizeOptionalString(args.caption);
      const visualNotes = normalizeOptionalString(args.visual_notes);
      const scheduledDate = normalizeOptionalString(args.scheduled_date);

      const { rules: brandRules } = parseBrandComplianceProfile(
        brand.settings,
      );
      const violation = runBrandComplianceCheck(
        { title, hook, script_body: scriptBody, caption },
        brandRules,
      );
      if (violation.status === "NEEDS_REVISION") {
        const first = violation.flags[0];
        return {
          ok: false,
          result: {
            error: `${brand.name} compliance violation: remove "${first.phrase}" (${first.reason}). Use "${first.suggestion}" instead, then retry add_content_item.`,
          },
          summary: `Blocked non-compliant ${brand.name} copy`,
        };
      }

      const { data, error } = await supabase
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
          created_by: userId,
        })
        .select("id, title, platform, content_type, status, scheduled_date")
        .single();

      if (error || !data) {
        return {
          ok: false,
          result: { error: error?.message ?? "Insert failed." },
          summary: `Failed to add item: ${error?.message ?? "unknown error"}`,
        };
      }

      return {
        ok: true,
        mutated: true,
        result: { created: data },
        summary: `Added "${data.title}" (${data.status})`,
      };
    }

    case "update_content_status": {
      const rawStatus = normalizeOptionalString(args.status);
      if (!rawStatus || !VALID_CONTENT_STATUSES.has(rawStatus as ContentStatus)) {
        return {
          ok: false,
          result: { error: "A valid target status is required." },
          summary: "Rejected update_content_status: invalid status",
        };
      }
      const nextStatus = rawStatus as ContentStatus;

      const contentId = normalizeOptionalString(args.content_id);
      const titleQuery = normalizeOptionalString(args.title_query);

      let targetId: string | null = null;
      if (contentId && UUID_REGEX.test(contentId)) {
        const { data } = await supabase
          .from("content_items")
          .select("id")
          .eq("brand_id", brand.id)
          .eq("id", contentId)
          .maybeSingle();
        targetId = data?.id ?? null;
      } else {
        const lookup = titleQuery ?? contentId;
        if (lookup) {
          const { data } = await supabase
            .from("content_items")
            .select("id, title")
            .eq("brand_id", brand.id)
            .ilike("title", `%${lookup}%`)
            .order("updated_at", { ascending: false })
            .limit(1);
          targetId = data?.[0]?.id ?? null;
        }
      }

      if (!targetId) {
        return {
          ok: false,
          result: {
            error:
              "Could not find a matching content item for this brand. Call get_calendar first to get the exact content_id.",
          },
          summary: "Content item not found for status update",
        };
      }

      const patch: Record<string, unknown> = { status: nextStatus };
      const clientFeedback = normalizeOptionalString(args.client_feedback);
      const scheduledDate = normalizeOptionalString(args.scheduled_date);
      if (clientFeedback !== null) patch.client_feedback = clientFeedback;
      if (scheduledDate !== null) patch.scheduled_date = scheduledDate;
      if (nextStatus === "approved") {
        patch.approved_by = userId;
        patch.approved_at = new Date().toISOString();
      }

      const { data: updated, error } = await supabase
        .from("content_items")
        .update(patch)
        .eq("brand_id", brand.id)
        .eq("id", targetId)
        .select("id, title, platform, status, scheduled_date, client_feedback")
        .single();

      if (error || !updated) {
        return {
          ok: false,
          result: { error: error?.message ?? "Update failed." },
          summary: `Status update failed: ${error?.message ?? "unknown error"}`,
        };
      }

      return {
        ok: true,
        mutated: true,
        result: { updated },
        summary: `Updated "${updated.title}" -> ${updated.status}`,
      };
    }

    case "get_calendar": {
      const startDate = normalizeOptionalString(args.start_date);
      const endDate = normalizeOptionalString(args.end_date);
      const rawStatus = normalizeOptionalString(args.status);
      const platform = normalizeOptionalString(args.platform);
      const limit = asLimitedInt(args.limit, 15, 30);

      let query = supabase
        .from("content_items")
        .select(
          "id, title, platform, content_type, status, scheduled_date, hook, published_url, metadata, client_feedback, updated_at",
        )
        .eq("brand_id", brand.id)
        .order("scheduled_date", { ascending: true, nullsFirst: false })
        .order("updated_at", { ascending: false })
        .limit(limit);

      if (startDate) query = query.gte("scheduled_date", startDate);
      if (endDate) query = query.lte("scheduled_date", endDate);
      if (rawStatus && VALID_CONTENT_STATUSES.has(rawStatus as ContentStatus)) {
        query = query.eq("status", rawStatus);
      }
      if (platform) query = query.eq("platform", platform);

      const { data, error } = await query;
      if (error) {
        return {
          ok: false,
          result: { error: error.message },
          summary: `Calendar fetch failed: ${error.message}`,
        };
      }

      const items = data ?? [];
      return {
        ok: true,
        result: { count: items.length, items },
        summary: `Loaded ${items.length} content item(s)`,
      };
    }

    case "get_latest_report": {
      const rawType = normalizeOptionalString(args.report_type);
      const limit = asLimitedInt(args.limit, 3, 10);

      let query = supabase
        .from("reports")
        .select(
          "id, report_type, title, period_start, period_end, summary, content_markdown, metrics, is_client_visible, created_at",
        )
        .eq("brand_id", brand.id)
        .order("period_end", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
        .limit(limit);

      if (rawType && rawType !== "all" && VALID_REPORT_TYPES.has(rawType as ReportType)) {
        query = query.eq("report_type", rawType);
      }

      const { data, error } = await query;
      if (error) {
        return {
          ok: false,
          result: { error: error.message },
          summary: `Report fetch failed: ${error.message}`,
        };
      }

      const reports = (data ?? []).map((r) => ({
        ...r,
        content_markdown: r.content_markdown.slice(0, 3500),
      }));

      return {
        ok: true,
        result: { count: reports.length, reports },
        summary: `Fetched ${reports.length} report(s)`,
      };
    }

    case "search_brand_docs":
      return executeSearchBrandDocs(supabase, brand.id, args);

    default:
      return {
        ok: false,
        result: { error: `Unknown tool '${name}'.` },
        summary: `Unknown tool: ${name}`,
      };
  }
}

export async function GET(request: NextRequest) {
  try {
    const brandSlug = request.nextUrl.searchParams.get("brandSlug");
    const resolved = await resolveAgencyAndBrand(brandSlug);
    if ("error" in resolved) return resolved.error;

    const messages = await fetchChatHistory(resolved.supabase, {
      brandId: resolved.brand.id,
      portal: "internal",
    });

    return NextResponse.json({
      brand: {
        id: resolved.brand.id,
        slug: resolved.brand.slug,
        name: resolved.brand.name,
      },
      messages,
    });
  } catch (err) {
    return buildChatErrorResponse(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as {
      brandSlug?: string;
      message?: string;
      sessionHistory?: Array<{ role: "user" | "assistant"; content: string }>;
    } | null;

    const userMessageText = body?.message?.trim() ?? "";
    if (!userMessageText) {
      return NextResponse.json(
        { error: "Message text is required." },
        { status: 400 },
      );
    }

    const resolved = await resolveAgencyAndBrand(body?.brandSlug ?? null);
    if ("error" in resolved) return resolved.error;

    const { context, supabase, brand } = resolved;

    if (!parseBrandAISettings(brand.settings).ai_enabled) {
      return NextResponse.json(
        { error: "AI features are disabled for this brand by Admin." },
        { status: 403 },
      );
    }

    const historyBeforeTurn = Array.isArray(body?.sessionHistory)
      ? body.sessionHistory
          .filter(
            (m) =>
              m &&
              (m.role === "user" || m.role === "assistant") &&
              typeof m.content === "string",
          )
          .slice(-12)
      : [];

    const cachedDocs = await getBrandDocsCached(brand.id);
    const brandDocs =
      cachedDocs.length > 0
        ? cachedDocs
        : await fetchBrandDocsSnapshot(supabase, brand.id);

    const userMessage = await insertChatMessage(supabase, {
      brandId: brand.id,
      userId: context.userId,
      portal: "internal",
      role: "user",
      content: userMessageText,
    });

    const systemInstruction = buildBrandSystemPrompt({
      brand,
      portal: "internal",
      brandDocs,
    });

    const result = await runGeminiToolLoop({
      systemInstruction,
      tools: INTERNAL_TOOLS,
      history: historyBeforeTurn,
      userMessage: userMessageText,
      executeTool: (name, args) =>
        executeInternalTool(supabase, brand, context.userId, name, args),
    });

    const assistantMessage = await insertChatMessage(supabase, {
      brandId: brand.id,
      userId: context.userId,
      portal: "internal",
      role: "assistant",
      content: result.replyText,
      toolCalls: result.toolCalls,
    });

    if (result.mutated) {
      await recordActivityNotification({
        brandId: brand.id,
        actorId: context.userId,
        actorEmail: context.email,
        eventType: "ai_content_mutation",
        title: `AI Copilot updated ${brand.name}`,
        description: `Executed ${result.toolCalls.map((t) => t.name).join(", ")}`,
        metadata: { brandSlug: brand.slug },
      });
    }

    return NextResponse.json({
      userMessage,
      assistantMessage,
      toolCalls: result.toolCalls,
      mutated: result.mutated,
      model: result.model,
    });
  } catch (err) {
    return buildChatErrorResponse(err);
  }
}
