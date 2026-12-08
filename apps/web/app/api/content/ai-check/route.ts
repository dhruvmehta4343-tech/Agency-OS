import { NextRequest, NextResponse } from "next/server";
import { getSessionContext, isAgencyRole } from "@/lib/auth";
import { parseBrandComplianceProfile } from "@/lib/compliance";
import {
  GeminiConfigError,
  GeminiQuotaError,
  createGeminiInteractionWithFallback,
  extractOutputText,
} from "@/lib/gemini";
import { getBrandDocsCached, parseBrandAISettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import type { Brand } from "@/types/database";

export async function POST(request: NextRequest) {
  const context = await getSessionContext();
  if (!context || !context.profile || !isAgencyRole(context.profile.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    brandSlug?: string;
    title?: string;
    platform?: string;
    contentType?: string;
    hook?: string;
    scriptBody?: string;
    caption?: string;
    visualNotes?: string;
  } | null;

  const brandSlug = body?.brandSlug?.trim();
  if (!brandSlug) {
    return NextResponse.json(
      { error: "brandSlug is required." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const { data: brand } = await supabase
    .from("brands")
    .select("*")
    .eq("slug", brandSlug)
    .maybeSingle<Brand>();

  if (!brand) {
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  }

  const aiSettings = parseBrandAISettings(brand.settings);
  if (!aiSettings.ai_enabled) {
    return NextResponse.json(
      { error: "AI features are currently disabled for this brand by Admin." },
      { status: 403 },
    );
  }

  const docs = await getBrandDocsCached(brand.id);
  const docsContext = docs
    .slice(0, 10)
    .map((d) => `### ${d.title}\n${d.content.slice(0, 1400)}`)
    .join("\n\n");

  const { pillars, rules } = parseBrandComplianceProfile(
    brand.settings,
    brand.slug,
  );
  const rulesContext =
    rules.length > 0
      ? rules
          .map(
            (r) =>
              `- AVOID "${r.phrase}" (${r.reason}) -> USE "${r.suggestion}"`,
          )
          .join("\n")
      : "";

  const prompt = [
    `You are the Senior Copy & Fact Editor for "${brand.name}".`,
    "Review the draft content item below for grammar, spelling, clarity, hook strength, and factual accuracy against the verified brand knowledge base and compliance rules.",
    "Do NOT invent claims not supported by the brand knowledge base.",
    "",
    `BRAND PILLARS: ${pillars.join(", ")}`,
    rulesContext ? `\nBRAND COMPLIANCE GUARDRAILS:\n${rulesContext}` : "",
    "",
    "BRAND KNOWLEDGE BASE:",
    docsContext || `Brand: ${brand.name} (${brand.industry ?? "Partner brand"})`,
    "",
    "DRAFT CONTENT:",
    `Title: ${body?.title ?? ""}`,
    `Platform: ${body?.platform ?? ""}`,
    `Format: ${body?.contentType ?? ""}`,
    `Hook: ${body?.hook ?? ""}`,
    `Script Body:\n${body?.scriptBody ?? ""}`,
    `Caption:\n${body?.caption ?? ""}`,
    `Visual Notes:\n${body?.visualNotes ?? ""}`,
    "",
    "Return ONLY valid JSON matching this exact shape (no markdown fences):",
    `{`,
    `  "summary": "1-2 sentence overall assessment",`,
    `  "grammarFixes": ["concise grammar/clarity issue found, or empty array"],`,
    `  "factChecks": ["factual/claim verification note against brand docs, or empty array"],`,
    `  "suggestions": {`,
    `    "hook": "improved hook only if improvement adds value, otherwise null",`,
    `    "script_body": "improved script body if edits help, otherwise null",`,
    `    "caption": "improved caption if edits help, otherwise null",`,
    `    "visual_notes": "improved visual notes if edits help, otherwise null"`,
    `  }`,
    `}`,
  ].join("\n");

  try {
    const { interaction } = await createGeminiInteractionWithFallback({
      params: {
        input: prompt,
        store: false,
      },
    });

    const rawText = extractOutputText(interaction).trim();
    const cleanedJson = rawText
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    const jsonBlock = cleanedJson.match(/\{[\s\S]*\}/)?.[0] ?? cleanedJson;

    const parsed = JSON.parse(jsonBlock) as {
      summary?: string;
      grammarFixes?: string[];
      factChecks?: string[];
      suggestions?: {
        hook?: string | null;
        script_body?: string | null;
        caption?: string | null;
        visual_notes?: string | null;
      };
    };

    return NextResponse.json({
      summary: parsed.summary ?? "Review complete.",
      grammarFixes: Array.isArray(parsed.grammarFixes)
        ? parsed.grammarFixes
        : [],
      factChecks: Array.isArray(parsed.factChecks) ? parsed.factChecks : [],
      suggestions: parsed.suggestions ?? {},
    });
  } catch (err) {
    if (err instanceof GeminiConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    if (err instanceof GeminiQuotaError) {
      return NextResponse.json({ error: err.message }, { status: 429 });
    }
    const message =
      err instanceof Error ? err.message : "AI script check failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
