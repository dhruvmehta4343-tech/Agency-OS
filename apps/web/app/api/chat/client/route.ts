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
import { getBrandDocsCached, parseBrandAISettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import type { Brand, ContentStatus, ReportType } from "@/types/database";

// Strictly Read-Only tools exposed to the Client Portal assistant.
// No mutations, no access to `idea` items, and no access to hidden reports.
const CLIENT_READ_ONLY_TOOLS: GeminiFunctionTool[] = [
  {
    type: "function",
    name: "get_client_calendar",
    description:
      "Read upcoming and active scheduled content items for this brand (excludes internal idea items).",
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
            "drafting",
            "client_review",
            "approved",
            "shooting",
            "editing",
            "scheduled",
            "published",
          ],
          description: "Optional visible pipeline status filter.",
        },
        limit: {
          type: "integer",
          description: "Maximum items to return (default 15, max 25).",
        },
      },
    },
  },
  {
    type: "function",
    name: "get_client_scripts",
    description:
      "Read script copy, hooks, captions, and review feedback for client-visible deliverables.",
    parameters: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: [
            "drafting",
            "client_review",
            "approved",
            "shooting",
            "editing",
            "scheduled",
            "published",
          ],
          description:
            "Filter scripts by status (for example 'client_review' for pending approvals).",
        },
        search: {
          type: "string",
          description: "Optional title or keyword filter.",
        },
        limit: {
          type: "integer",
          description: "Maximum scripts to return (default 8, max 15).",
        },
      },
    },
  },
  {
    type: "function",
    name: "get_client_reports",
    description:
      "Read client-visible research and performance analytics reports for this brand.",
    parameters: {
      type: "object",
      properties: {
        report_type: {
          type: "string",
          enum: ["weekly_research", "weekly_analytics", "campaign", "audit", "all"],
          description: "Report type filter; defaults to 'all'.",
        },
        limit: {
          type: "integer",
          description: "Maximum reports to return (default 3, max 8).",
        },
      },
    },
  },
  SEARCH_BRAND_DOCS_TOOL,
];

async function resolveScopedClientBrand(requestedSlug: string | null) {
  const context = await getSessionContext();
  if (!context) {
    return {
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (!context.profile) {
    return {
      error: NextResponse.json(
        { error: "Forbidden: user profile not provisioned." },
        { status: 403 },
      ),
    };
  }

  const supabase = await createClient();
  const slug = requestedSlug?.trim() || null;

  // Strict brand_id lock for client users: never trust client-supplied brandSlug over profile.brand_id.
  if (context.profile.role === "client") {
    if (!context.profile.brand_id || !context.homeBrand) {
      return {
        error: NextResponse.json(
          { error: "Forbidden: client account is not assigned to a brand." },
          { status: 403 },
        ),
      };
    }

    if (slug && slug !== context.homeBrand.slug) {
      return {
        error: NextResponse.json(
          { error: "Forbidden: cannot access another brand's portal." },
          { status: 403 },
        ),
      };
    }

    return { context, supabase, brand: context.homeBrand };
  }

  // Agency preview inside Client Portal still enforces strict read-only tools scoped to the requested brand.
  if (isAgencyRole(context.profile.role)) {
    const targetSlug = slug || "better-nutrition";
    const { data: brand, error: brandError } = await supabase
      .from("brands")
      .select("*")
      .eq("slug", targetSlug)
      .maybeSingle();

    if (brandError) {
      return {
        error: NextResponse.json({ error: brandError.message }, { status: 500 }),
      };
    }
    if (!brand) {
      return {
        error: NextResponse.json(
          { error: `Brand '${targetSlug}' not found.` },
          { status: 404 },
        ),
      };
    }

    return { context, supabase, brand: brand as Brand };
  }

  return {
    error: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
  };
}

async function executeClientReadOnlyTool(
  supabase: SupabaseClient,
  lockedBrandId: string,
  name: string,
  args: Record<string, unknown>,
): Promise<ToolExecutionOutcome> {
  switch (name) {
    case "get_client_calendar": {
      const startDate = normalizeOptionalString(args.start_date);
      const endDate = normalizeOptionalString(args.end_date);
      const rawStatus = normalizeOptionalString(args.status);
      const limit = asLimitedInt(args.limit, 15, 25);

      if (rawStatus === "idea") {
        return {
          ok: true,
          result: { count: 0, items: [] },
          summary: "Filtered out non-client-visible status",
        };
      }

      let query = supabase
        .from("content_items")
        .select(
          "id, title, platform, content_type, status, scheduled_date, published_url, approved_at, updated_at",
        )
        .eq("brand_id", lockedBrandId)
        .neq("status", "idea")
        .order("scheduled_date", { ascending: true, nullsFirst: false })
        .order("updated_at", { ascending: false })
        .limit(limit);

      if (startDate) query = query.gte("scheduled_date", startDate);
      if (endDate) query = query.lte("scheduled_date", endDate);
      if (rawStatus && VALID_CONTENT_STATUSES.has(rawStatus as ContentStatus)) {
        query = query.eq("status", rawStatus);
      }

      const { data, error } = await query;
      if (error) {
        return {
          ok: false,
          result: { error: error.message },
          summary: `Calendar lookup failed: ${error.message}`,
        };
      }

      const items = data ?? [];
      return {
        ok: true,
        result: { count: items.length, items },
        summary: `Loaded ${items.length} visible calendar item(s)`,
      };
    }

    case "get_client_scripts": {
      const rawStatus = normalizeOptionalString(args.status);
      const search = normalizeOptionalString(args.search);
      const limit = asLimitedInt(args.limit, 8, 15);

      if (rawStatus === "idea") {
        return {
          ok: true,
          result: { count: 0, scripts: [] },
          summary: "Filtered out non-client-visible status",
        };
      }

      let query = supabase
        .from("content_items")
        .select(
          "id, title, platform, content_type, status, hook, script_body, caption, visual_notes, published_url, metadata, client_feedback, scheduled_date, approved_at",
        )
        .eq("brand_id", lockedBrandId)
        .neq("status", "idea")
        .order("updated_at", { ascending: false })
        .limit(limit);

      if (rawStatus && VALID_CONTENT_STATUSES.has(rawStatus as ContentStatus)) {
        query = query.eq("status", rawStatus);
      }
      if (search) {
        query = query.ilike("title", `%${search}%`);
      }

      const { data, error } = await query;
      if (error) {
        return {
          ok: false,
          result: { error: error.message },
          summary: `Scripts lookup failed: ${error.message}`,
        };
      }

      const scripts = data ?? [];
      return {
        ok: true,
        result: { count: scripts.length, scripts },
        summary: `Loaded ${scripts.length} client script(s)`,
      };
    }

    case "get_client_reports": {
      const rawType = normalizeOptionalString(args.report_type);
      const limit = asLimitedInt(args.limit, 3, 8);

      let query = supabase
        .from("reports")
        .select(
          "id, report_type, title, period_start, period_end, summary, content_markdown, metrics, created_at",
        )
        .eq("brand_id", lockedBrandId)
        .eq("is_client_visible", true)
        .order("period_end", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
        .limit(limit);

      if (
        rawType &&
        rawType !== "all" &&
        VALID_REPORT_TYPES.has(rawType as ReportType)
      ) {
        query = query.eq("report_type", rawType);
      }

      const { data, error } = await query;
      if (error) {
        return {
          ok: false,
          result: { error: error.message },
          summary: `Report lookup failed: ${error.message}`,
        };
      }

      const reports = (data ?? []).map((r) => ({
        ...r,
        content_markdown: r.content_markdown.slice(0, 3500),
      }));

      return {
        ok: true,
        result: { count: reports.length, reports },
        summary: `Fetched ${reports.length} client-visible report(s)`,
      };
    }

    case "search_brand_docs":
      return executeSearchBrandDocs(supabase, lockedBrandId, args);

    default:
      return {
        ok: false,
        result: {
          error: `Tool '${name}' is not permitted in the read-only Client Portal.`,
        },
        summary: `Blocked unauthorized tool: ${name}`,
      };
  }
}

export async function GET(request: NextRequest) {
  try {
    const brandSlug = request.nextUrl.searchParams.get("brandSlug");
    const resolved = await resolveScopedClientBrand(brandSlug);
    if ("error" in resolved) return resolved.error;

    const messages = await fetchChatHistory(resolved.supabase, {
      brandId: resolved.brand.id,
      portal: "client",
      userId: resolved.context.userId,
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

    const resolved = await resolveScopedClientBrand(body?.brandSlug ?? null);
    if ("error" in resolved) return resolved.error;

    const { context, supabase, brand } = resolved;
    if (!parseBrandAISettings(brand.settings).ai_enabled) {
      return NextResponse.json(
        { error: "AI Assistant is turned off for this brand by Admin." },
        { status: 403 },
      );
    }

    // Explicit locked brand ID passed to all tool executions and DB operations.
    const lockedBrandId = brand.id;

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

    const cachedDocs = await getBrandDocsCached(lockedBrandId);
    const brandDocs =
      cachedDocs.length > 0
        ? cachedDocs
        : await fetchBrandDocsSnapshot(supabase, lockedBrandId);

    const userMessage = await insertChatMessage(supabase, {
      brandId: lockedBrandId,
      userId: context.userId,
      portal: "client",
      role: "user",
      content: userMessageText,
    });

    const systemInstruction = buildBrandSystemPrompt({
      brand,
      portal: "client",
      brandDocs,
    });

    const result = await runGeminiToolLoop({
      systemInstruction,
      tools: CLIENT_READ_ONLY_TOOLS,
      history: historyBeforeTurn,
      userMessage: userMessageText,
      executeTool: (name, args) =>
        executeClientReadOnlyTool(supabase, lockedBrandId, name, args),
    });

    const assistantMessage = await insertChatMessage(supabase, {
      brandId: lockedBrandId,
      userId: context.userId,
      portal: "client",
      role: "assistant",
      content: result.replyText,
      toolCalls: result.toolCalls,
    });

    return NextResponse.json({
      userMessage,
      assistantMessage,
      toolCalls: result.toolCalls,
      model: result.model,
    });
  } catch (err) {
    return buildChatErrorResponse(err);
  }
}
