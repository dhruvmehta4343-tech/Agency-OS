import { NextRequest, NextResponse } from "next/server";
import { getSessionContext, isAgencyRole } from "@/lib/auth";
import {
  GEMINI_IMAGE_FALLBACK_MODELS,
  GeminiConfigError,
  GeminiQuotaError,
  createGeminiInteractionWithFallback,
} from "@/lib/gemini";
import { parseBrandAISettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  try {
    const context = await getSessionContext();
    if (!context) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!context.profile || !isAgencyRole(context.profile.role)) {
      return NextResponse.json(
        { error: "Forbidden: internal agency access required." },
        { status: 403 },
      );
    }

    const body = (await request.json().catch(() => null)) as {
      brandSlug?: string;
      title?: string;
      hook?: string;
      script_body?: string;
      visual_notes?: string;
      customPrompt?: string;
    } | null;

    const brandSlug = body?.brandSlug?.trim() || "";
    const title = body?.title?.trim() || "";
    const customPrompt = body?.customPrompt?.trim() || "";

    if (!brandSlug) {
      return NextResponse.json(
        { error: "Specify which brand this reference image is for." },
        { status: 400 },
      );
    }

    if (!title && !customPrompt) {
      return NextResponse.json(
        { error: "Provide a content title or visual prompt first." },
        { status: 400 },
      );
    }

    const supabase = await createClient();
    const { data: brand } = await supabase
      .from("brands")
      .select("name, industry, settings")
      .eq("slug", brandSlug)
      .maybeSingle<{
        name: string;
        industry: string | null;
        settings: Record<string, unknown>;
      }>();

    if (brand && !parseBrandAISettings(brand.settings).ai_enabled) {
      return NextResponse.json(
        { error: "AI features are disabled for this brand by Admin." },
        { status: 403 },
      );
    }

    const brandName = brand?.name ?? "Better Nutrition";
    const isBetterNutrition = brandSlug === "better-nutrition";

    const visualPrompt = [
      `Create a high-craft vertical social media storyboard / visual shoot reference frame (9:16 composition) for ${brandName}.`,
      title ? `Concept Title: ${title}` : "",
      body?.hook ? `Opening Hook: ${body.hook}` : "",
      body?.visual_notes ? `Visual Direction: ${body.visual_notes}` : "",
      body?.script_body
        ? `Script Context: ${body.script_body.slice(0, 350)}`
        : "",
      customPrompt ? `Extra Art Direction: ${customPrompt}` : "",
      isBetterNutrition
        ? "Visual style: authentic Indian home kitchen or golden farm harvest, warm natural daylight, clean wholesome nutrition staples, zero synthetic/chemical imagery."
        : "Visual style: clean modern editorial commercial photography.",
    ]
      .filter(Boolean)
      .join("\n");

    const { interaction, model: imageModel } =
      await createGeminiInteractionWithFallback({
        preferredModel:
          process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-3.1-flash-lite-image",
        fallbacks: GEMINI_IMAGE_FALLBACK_MODELS,
        params: {
          input: visualPrompt,
          store: false,
        },
      });

    let imageData = interaction.output_image?.data;
    let mimeType = interaction.output_image?.mime_type || "image/png";

    if (!imageData && Array.isArray(interaction.steps)) {
      for (const step of interaction.steps) {
        if (!step || typeof step !== "object") continue;
        const record = step as Record<string, unknown>;
        if (record.type === "model_output" && Array.isArray(record.content)) {
          for (const block of record.content) {
            if (
              block &&
              typeof block === "object" &&
              (block as Record<string, unknown>).type === "image" &&
              typeof (block as Record<string, unknown>).data === "string"
            ) {
              imageData = (block as Record<string, unknown>).data as string;
              const blockMime = (block as Record<string, unknown>).mime_type;
              if (typeof blockMime === "string") mimeType = blockMime;
              break;
            }
          }
        }
        if (imageData) break;
      }
    }

    if (!imageData) {
      return NextResponse.json(
        {
          error:
            "Gemini did not return an image frame for this prompt. Try refining Visual Notes or Title.",
        },
        { status: 502 },
      );
    }

    return NextResponse.json({
      dataUrl: `data:${mimeType};base64,${imageData}`,
      mimeType,
      promptUsed: visualPrompt,
      model: imageModel,
    });
  } catch (err) {
    if (err instanceof GeminiConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    if (err instanceof GeminiQuotaError) {
      return NextResponse.json({ error: err.message }, { status: 429 });
    }
    const message =
      err instanceof Error ? err.message : "Failed to generate AI visual reference.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
