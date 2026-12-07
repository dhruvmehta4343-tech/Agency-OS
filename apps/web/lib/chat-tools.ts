import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PIPELINE_STAGES } from "@/lib/constants";
import {
  GeminiConfigError,
  GeminiQuotaError,
  type GeminiFunctionTool,
  type ToolExecutionOutcome,
} from "@/lib/gemini";
import type {
  BrandDocType,
  ChatMessage,
  ChatPortal,
  ChatRole,
  ContentStatus,
  ReportType,
} from "@/types/database";

export const VALID_CONTENT_STATUSES = new Set<ContentStatus>(
  PIPELINE_STAGES.map((stage) => stage.value),
);

export const VALID_REPORT_TYPES = new Set<ReportType>([
  "weekly_research",
  "weekly_analytics",
  "campaign",
  "audit",
]);

export const VALID_DOC_TYPES = new Set<BrandDocType>([
  "positioning",
  "products",
  "skill",
  "guideline",
  "other",
]);

export const SEARCH_BRAND_DOCS_TOOL: GeminiFunctionTool = {
  type: "function",
  name: "search_brand_docs",
  description:
    "Search the active brand's Brand Brain documents (positioning, products, caption skills, compliance rules, guidelines).",
  parameters: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description: "Keywords or topic to look up in brand docs (optional; omit to list docs).",
      },
      doc_type: {
        type: "string",
        enum: ["positioning", "products", "skill", "guideline", "other"],
        description: "Optional document category filter.",
      },
    },
  },
};

export async function fetchBrandDocsSnapshot(
  supabase: SupabaseClient,
  brandId: string,
) {
  const { data } = await supabase
    .from("brand_docs")
    .select("title, doc_type, content")
    .eq("brand_id", brandId)
    .order("doc_type", { ascending: true })
    .limit(6);

  return (data ?? []) as Array<{
    title: string;
    doc_type: BrandDocType;
    content: string;
  }>;
}

export async function executeSearchBrandDocs(
  supabase: SupabaseClient,
  brandId: string,
  args: Record<string, unknown>,
): Promise<ToolExecutionOutcome> {
  const rawQuery = typeof args.query === "string" ? args.query.trim() : "";
  const rawDocType = typeof args.doc_type === "string" ? args.doc_type.trim() : "";

  let dbQuery = supabase
    .from("brand_docs")
    .select("id, slug, title, doc_type, content, updated_at")
    .eq("brand_id", brandId)
    .order("updated_at", { ascending: false });

  if (rawDocType && VALID_DOC_TYPES.has(rawDocType as BrandDocType)) {
    dbQuery = dbQuery.eq("doc_type", rawDocType);
  }

  const { data, error } = await dbQuery.limit(25);
  if (error) {
    return {
      ok: false,
      result: { error: error.message },
      summary: `Brand docs query failed: ${error.message}`,
    };
  }

  const rows = data ?? [];
  const tokens = rawQuery
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 1);

  const matched =
    tokens.length === 0
      ? rows
      : rows.filter((row) => {
          const haystack = `${row.title} ${row.slug} ${row.doc_type} ${row.content}`.toLowerCase();
          return tokens.some((token) => haystack.includes(token));
        });

  const docs = (matched.length > 0 ? matched : rows).slice(0, 6).map((doc) => ({
    slug: doc.slug,
    title: doc.title,
    doc_type: doc.doc_type,
    content: doc.content.slice(0, 2500),
    updated_at: doc.updated_at,
  }));

  return {
    ok: true,
    result: {
      count: docs.length,
      docs,
    },
    summary: `Found ${docs.length} brand doc(s)${rawQuery ? ` matching "${rawQuery}"` : ""}`,
  };
}

export async function fetchChatHistory(
  supabase: SupabaseClient,
  {
    brandId,
    portal,
    userId,
    limit = 40,
  }: {
    brandId: string;
    portal: ChatPortal;
    userId?: string;
    limit?: number;
  },
): Promise<ChatMessage[]> {
  let query = supabase
    .from("chat_messages")
    .select("*")
    .eq("brand_id", brandId)
    .eq("portal", portal)
    .order("created_at", { ascending: true })
    .limit(limit);

  if (userId) {
    query = query.eq("user_id", userId);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(`Failed to fetch chat history: ${error.message}`);
  }
  return (data ?? []) as ChatMessage[];
}

export async function insertChatMessage(
  supabase: SupabaseClient,
  {
    brandId,
    userId,
    portal,
    role,
    content,
    toolCalls = null,
  }: {
    brandId: string;
    userId: string;
    portal: ChatPortal;
    role: ChatRole;
    content: string;
    toolCalls?: unknown[] | null;
  },
): Promise<ChatMessage> {
  const { data, error } = await supabase
    .from("chat_messages")
    .insert({
      brand_id: brandId,
      user_id: userId,
      portal,
      role,
      content,
      tool_calls: toolCalls,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(
      `Failed to save chat message: ${error?.message ?? "Unknown database error"}`,
    );
  }

  return data as ChatMessage;
}

export function normalizeOptionalString(val: unknown): string | null {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function asLimitedInt(value: unknown, fallback: number, max = 30): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.min(Math.max(Math.trunc(value), 1), max);
  }
  return fallback;
}

export function buildChatErrorResponse(error: unknown) {
  if (error instanceof GeminiConfigError) {
    return NextResponse.json({ error: error.message }, { status: 503 });
  }
  if (error instanceof GeminiQuotaError) {
    return NextResponse.json({ error: error.message }, { status: 429 });
  }
  const message =
    error instanceof Error ? error.message : "Unexpected chat error occurred.";
  return NextResponse.json({ error: message }, { status: 500 });
}
