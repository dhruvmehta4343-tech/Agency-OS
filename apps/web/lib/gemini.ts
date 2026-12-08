import { GoogleGenAI } from "@google/genai";
import { parseBrandComplianceProfile } from "@/lib/compliance";
import { parseBrandAISettings } from "@/lib/settings";
import type { Brand, BrandDoc, ChatPortal, ChatRole } from "@/types/database";

const MAX_TOOL_ITERATIONS = 6;
const MAX_HISTORY_TURNS = 12;

export class GeminiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiConfigError";
  }
}

export class GeminiQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiQuotaError";
  }
}

export interface GeminiFunctionTool {
  type: "function";
  name: string;
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export interface ExecutedToolCall {
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  summary: string;
}

export interface ToolExecutionOutcome {
  result: unknown;
  summary: string;
  ok?: boolean;
  mutated?: boolean;
}

export type ToolExecutor = (
  name: string,
  args: Record<string, unknown>,
) => Promise<ToolExecutionOutcome>;

export const GEMINI_TEXT_FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-flash-latest",
  "gemini-3.8-flash",
  "gemma-4-31b-it",
] as const;

export const GEMINI_TOOL_FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-flash-latest",
  "gemini-3.8-flash",
] as const;

export const GEMINI_IMAGE_FALLBACK_MODELS = [
  "gemini-3.1-flash-lite-image",
  "gemini-3.1-flash-image",
] as const;

// In-memory cooldown for quota-exhausted models so warm serverless instances skip straight to healthy models
const modelCooldownUntil = new Map<string, number>();
const QUOTA_COOLDOWN_MS = 15 * 60 * 1000;

export function getGeminiModelName(): string {
  // Default to high-quota gemini-3.5-flash-lite, while permitting deployment override via GEMINI_MODEL.
  return process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
}

function buildOrderedCandidates(
  preferred: string | undefined,
  fallbacks: readonly string[],
): string[] {
  const unique = Array.from(
    new Set(
      [preferred?.trim(), ...fallbacks].filter(
        (m): m is string => Boolean(m && m.length > 0),
      ),
    ),
  );
  const now = Date.now();
  const ready: string[] = [];
  const cooled: string[] = [];
  for (const model of unique) {
    const until = modelCooldownUntil.get(model) ?? 0;
    if (until > now) {
      cooled.push(model);
    } else {
      ready.push(model);
    }
  }
  return [...ready, ...cooled];
}

export function isQuotaOrRateLimitError(err: unknown): boolean {
  const record = err as { status?: number; message?: string } | null;
  if (record?.status === 429) return true;
  const msg = (err instanceof Error ? err.message : String(err ?? "")).toLowerCase();
  return (
    msg.includes("429") ||
    msg.includes("rate limit") ||
    msg.includes("resource_exhausted") ||
    msg.includes("quota")
  );
}

function isFailoverEligibleError(err: unknown): boolean {
  if (isQuotaOrRateLimitError(err)) return true;
  const record = err as { status?: number } | null;
  if (record?.status === 404 || record?.status === 503) return true;
  const msg = (err instanceof Error ? err.message : String(err ?? "")).toLowerCase();
  return (
    msg.includes("not found") ||
    msg.includes("does not exist") ||
    msg.includes("unavailable") ||
    msg.includes("overloaded") ||
    msg.includes("not supported")
  );
}

export interface GeminiInteractionParams {
  input: string | Array<Record<string, unknown>>;
  system_instruction?: string;
  tools?: GeminiFunctionTool[];
  previous_interaction_id?: string;
  store?: boolean;
}

export interface GeminiInteractionResponse {
  id: string;
  output_text?: string | null;
  output_image?: { data?: string; mime_type?: string } | null;
  steps?: unknown[];
}

export async function createGeminiInteractionWithFallback({
  client = getGenAIClient(),
  preferredModel,
  fallbacks = GEMINI_TEXT_FALLBACK_MODELS,
  params,
}: {
  client?: GoogleGenAI;
  preferredModel?: string;
  fallbacks?: readonly string[];
  params: GeminiInteractionParams;
}): Promise<{ interaction: GeminiInteractionResponse; model: string }> {
  const candidates = buildOrderedCandidates(
    preferredModel ?? getGeminiModelName(),
    fallbacks,
  );

  let lastError: unknown;
  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    try {
      const requestBody = {
        ...params,
        model,
      } as unknown as Parameters<GoogleGenAI["interactions"]["create"]>[0];
      const interaction = (await client.interactions.create(
        requestBody,
      )) as unknown as GeminiInteractionResponse;
      return { interaction, model };
    } catch (err) {
      lastError = err;
      if (isQuotaOrRateLimitError(err)) {
        modelCooldownUntil.set(model, Date.now() + QUOTA_COOLDOWN_MS);
      }
      if (!isFailoverEligibleError(err) || i === candidates.length - 1) {
        if (isQuotaOrRateLimitError(err)) {
          throw new GeminiQuotaError(
            "AI free-tier rate limit reached across available Gemini models. Please try again in a few minutes or add billing in Google AI Studio.",
          );
        }
        throw err;
      }
    }
  }

  throw lastError;
}

export function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiConfigError(
      "GEMINI_API_KEY is not configured on the server. Add it to apps/web/.env.local to enable AI chat.",
    );
  }
  return new GoogleGenAI({ apiKey });
}

export function buildBrandSystemPrompt({
  brand,
  portal,
  brandDocs,
}: {
  brand: Brand;
  portal: ChatPortal;
  brandDocs: Pick<BrandDoc, "title" | "doc_type" | "content">[];
}): string {
  const todayIso = new Date().toISOString().slice(0, 10);
  const { pillars: brandPillars, rules: brandRules } =
    parseBrandComplianceProfile(brand.settings);
  const aiSettings = parseBrandAISettings(brand.settings);

  const docsSummary =
    brandDocs.length > 0
      ? brandDocs
          .slice(0, 6)
          .map(
            (doc) =>
              `- [${doc.doc_type}] ${doc.title}: ${doc.content.slice(0, 400).replace(/\s+/g, " ")}`,
          )
          .join("\n")
      : "No brand docs cached yet; rely on search_brand_docs tool if available.";

  // Guardrails come from this brand's own pillars and compliance rules.
  const brandGuardrails = `
BRAND GUARDRAILS FOR ${brand.name.toUpperCase()} (STRICT):
- Content pillars: ${brandPillars.join(", ")}.
${
  brandRules.length > 0
    ? brandRules
        .map(
          (r) =>
            `- NEVER use "${r.phrase}" — ${r.reason} Use instead: ${r.suggestion}`,
        )
        .join("\n")
    : `- No compliance rules recorded yet for this brand. Avoid unverifiable superlatives, guarantees, and medical claims.`
}
- Only state facts found in the brand context snapshot or returned by a tool.`;

  const portalRoleSection =
    portal === "internal"
      ? `ROLE & CAPABILITIES (INTERNAL AGENCY ASSISTANT):
You are the TAThouse AI Co-Pilot helping the creative team manage ${brand.name} (${brand.slug}).
- You have READ and WRITE access via tools: you can query the content calendar, search brand brain docs, inspect weekly research/analytics reports, create new content items (add_content_item), and update item statuses/feedback (update_content_status).
- Use tools proactively whenever asked about real calendar items, brand guidelines, reports, or when asked to create/update content.
- Never invent dates, metrics, or statuses that were not returned by a tool.
- When you mutate data (adding or updating a content item), state clearly what changed (title, platform, status, scheduled date).`
      : `ROLE & CAPABILITIES (CLIENT PORTAL ASSISTANT — STRICT READ-ONLY):
You are the Client Brand Partner Assistant for ${brand.name} inside their private Client Portal.
- You have STRICT READ-ONLY access to ${brand.name}'s approved/active production data, scripts, and client-visible reports.
- NEVER reveal, speculate about, or mention internal agency brainstorming items (status = 'idea') or non-client-visible internal reports.
- You CANNOT modify content items, approve scripts, or change statuses directly. If the client wants to approve a script or request edits, politely direct them to the "Scripts to Review" tab to click "Approve" or "Request Edits".
- Always verify facts with your read-only tools before answering. Only report metrics, dates, and scripts returned by tools.`;

  const aiPreferencesNote = `
BRAND AI PREFERENCES:
- Research Cadence: ${aiSettings.research_cadence} (target delivery: ${aiSettings.delivery_day})
- Analytics Cadence: ${aiSettings.analytics_cadence}
- Report Tone: ${aiSettings.report_tone.replace(/_/g, " ")}
- Tailor suggestions and output depth to match these preferences.`;

  return `Current Date: ${todayIso}
Active Brand: ${brand.name} (slug: ${brand.slug}, industry: ${brand.industry ?? "Consumer Brand"})
Website: ${brand.website_url ?? "N/A"}

${portalRoleSection}
${aiPreferencesNote}
${brandGuardrails}

BRAND CONTEXT SNAPSHOT:
${docsSummary}`;
}

export function formatConversationInput(
  history: Array<{ role: ChatRole; content: string }>,
  latestUserMessage: string,
): string {
  const recent = history
    .filter((m) => (m.role === "user" || m.role === "assistant") && m.content.trim())
    .slice(-MAX_HISTORY_TURNS);

  if (recent.length === 0) {
    return latestUserMessage;
  }

  const transcript = recent
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content.trim()}`)
    .join("\n\n");

  return `Previous conversation context:\n${transcript}\n\nCurrent User Message:\n${latestUserMessage}`;
}

interface ExtractedFunctionCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

function extractFunctionCalls(steps: unknown[] | undefined): ExtractedFunctionCall[] {
  if (!Array.isArray(steps)) return [];

  const calls: ExtractedFunctionCall[] = [];
  for (const step of steps) {
    if (!step || typeof step !== "object") continue;
    const candidate = step as Record<string, unknown>;
    if (candidate.type === "function_call" && typeof candidate.name === "string") {
      calls.push({
        id:
          typeof candidate.id === "string" && candidate.id.length > 0
            ? candidate.id
            : `call_${calls.length + 1}`,
        name: candidate.name,
        arguments:
          candidate.arguments && typeof candidate.arguments === "object"
            ? (candidate.arguments as Record<string, unknown>)
            : {},
      });
    }
  }
  return calls;
}

export function extractOutputText(interaction: {
  output_text?: string | null;
  steps?: unknown[];
}): string {
  if (typeof interaction.output_text === "string" && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }

  if (!Array.isArray(interaction.steps)) {
    return "";
  }

  const textChunks: string[] = [];
  for (const step of interaction.steps) {
    if (!step || typeof step !== "object") continue;
    const s = step as Record<string, unknown>;
    if (s.type === "model_output" && Array.isArray(s.content)) {
      for (const block of s.content) {
        if (
          block &&
          typeof block === "object" &&
          (block as Record<string, unknown>).type === "text" &&
          typeof (block as Record<string, unknown>).text === "string"
        ) {
          textChunks.push((block as Record<string, unknown>).text as string);
        }
      }
    }
  }

  return textChunks.join("\n").trim();
}

export async function runGeminiToolLoop({
  systemInstruction,
  tools,
  history,
  userMessage,
  executeTool,
  model = getGeminiModelName(),
}: {
  systemInstruction: string;
  tools: GeminiFunctionTool[];
  history: Array<{ role: ChatRole; content: string }>;
  userMessage: string;
  executeTool: ToolExecutor;
  model?: string;
}): Promise<{
  replyText: string;
  toolCalls: ExecutedToolCall[];
  mutated: boolean;
  model: string;
}> {
  const client = getGenAIClient();
  const executedToolCalls: ExecutedToolCall[] = [];
  let mutated = false;

  const { interaction: initialInteraction, model: resolvedModel } =
    await createGeminiInteractionWithFallback({
      client,
      preferredModel: model,
      fallbacks:
        tools.length > 0
          ? GEMINI_TOOL_FALLBACK_MODELS
          : GEMINI_TEXT_FALLBACK_MODELS,
      params: {
        system_instruction: systemInstruction,
        tools,
        input: formatConversationInput(history, userMessage),
        store: true,
      },
    });
  let interaction = initialInteraction;
  const activeModel = resolvedModel;

  for (let iteration = 0; iteration < MAX_TOOL_ITERATIONS; iteration++) {
    const calls = extractFunctionCalls(interaction.steps);
    if (calls.length === 0) {
      break;
    }

    const resultSteps = await Promise.all(
      calls.map(async (call) => {
        try {
          const outcome = await executeTool(call.name, call.arguments);
          const ok = outcome.ok ?? true;
          if (outcome.mutated) {
            mutated = true;
          }
          executedToolCalls.push({
            name: call.name,
            args: call.arguments,
            ok,
            summary: outcome.summary,
          });
          return {
            type: "function_result" as const,
            call_id: call.id,
            name: call.name,
            is_error: !ok,
            result: JSON.stringify(outcome.result),
          };
        } catch (err) {
          const message =
            err instanceof Error ? err.message : "Tool execution failed.";
          executedToolCalls.push({
            name: call.name,
            args: call.arguments,
            ok: false,
            summary: message,
          });
          return {
            type: "function_result" as const,
            call_id: call.id,
            name: call.name,
            is_error: true,
            result: JSON.stringify({ error: message }),
          };
        }
      }),
    );

    interaction = await client.interactions.create({
      model: activeModel,
      system_instruction: systemInstruction,
      tools,
      previous_interaction_id: interaction.id,
      input: resultSteps,
      store: true,
    });
  }

  const replyText =
    extractOutputText(interaction) ||
    "I completed the request, though no additional text response was generated.";

  return {
    replyText,
    toolCalls: executedToolCalls,
    mutated,
    model: activeModel,
  };
}
