import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { getSessionContext, isAgencyRole } from "@/lib/auth";
import { recordActivityNotification } from "@/lib/notifications";
import {
  getPlatformSettingsCached,
  parseBrandAISettings,
  parseUserPreferences,
} from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import type { Brand, PlatformSettings, UserPreferences } from "@/types/database";

export async function GET(request: NextRequest) {
  const context = await getSessionContext();
  if (!context || !context.profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const brandSlug = request.nextUrl.searchParams.get("brandSlug")?.trim();
  const isAgency = isAgencyRole(context.profile.role);
  const supabase = await createClient();

  let brand: Brand | null = null;
  if (brandSlug) {
    if (isAgency) {
      const { data } = await supabase
        .from("brands")
        .select("*")
        .eq("slug", brandSlug)
        .maybeSingle<Brand>();
      brand = data ?? null;
    } else if (context.homeBrand?.slug === brandSlug) {
      brand = context.homeBrand;
    }
  } else if (!isAgency) {
    brand = context.homeBrand;
  }

  const platformSettings = isAgency ? await getPlatformSettingsCached() : null;

  return NextResponse.json({
    role: context.profile.role,
    userPreferences: parseUserPreferences(context.profile.preferences),
    brand,
    brandAISettings: brand ? parseBrandAISettings(brand.settings) : null,
    platformSettings,
  });
}

export async function PATCH(request: NextRequest) {
  const context = await getSessionContext();
  if (!context || !context.profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    scope?: "user" | "brand" | "platform";
    brandSlug?: string;
    userPreferences?: Partial<UserPreferences>;
    brandDetails?: {
      name?: string;
      industry?: string | null;
      website_url?: string | null;
      logo_url?: string | null;
      brand_accent?: string;
      default_platform?: string;
    };
    brandAISettings?: Record<string, unknown>;
    platformSettings?: Partial<PlatformSettings>;
  } | null;

  const supabase = await createClient();
  const isAgency = isAgencyRole(context.profile.role);
  const isAdmin = context.profile.role === "agency_admin";

  if (body?.scope === "user") {
    const merged = parseUserPreferences({
      ...(context.profile.preferences ?? {}),
      ...(body.userPreferences ?? {}),
    });

    const { error } = await supabase
      .from("profiles")
      .update({ preferences: merged })
      .eq("id", context.userId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const res = NextResponse.json({ ok: true, userPreferences: merged });
    res.cookies.set("tathouse_theme", merged.theme, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
    return res;
  }

  if (body?.scope === "platform") {
    if (!isAdmin) {
      return NextResponse.json(
        { error: "Only Admins can modify Global Platform Settings." },
        { status: 403 },
      );
    }

    const p = body.platformSettings ?? {};
    const { data, error } = await supabase
      .from("platform_settings")
      .update({
        ...(typeof p.allow_internal_brand_creation === "boolean"
          ? { allow_internal_brand_creation: p.allow_internal_brand_creation }
          : {}),
        ...(p.default_ai_cadence
          ? { default_ai_cadence: p.default_ai_cadence }
          : {}),
        ...(p.default_theme ? { default_theme: p.default_theme } : {}),
        ...(p.default_gemini_model !== undefined
          ? { default_gemini_model: p.default_gemini_model || null }
          : {}),
        ...(Array.isArray(p.global_notification_emails)
          ? { global_notification_emails: p.global_notification_emails }
          : {}),
        updated_by: context.userId,
      })
      .eq("id", "global")
      .select("*")
      .single<PlatformSettings>();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    revalidateTag("platform-settings", "max");
    return NextResponse.json({ ok: true, platformSettings: data });
  }

  if (body?.scope === "brand") {
    const targetSlug = body.brandSlug?.trim();
    if (!targetSlug) {
      return NextResponse.json(
        { error: "brandSlug is required for brand settings." },
        { status: 400 },
      );
    }

    const { data: brand } = await supabase
      .from("brands")
      .select("*")
      .eq("slug", targetSlug)
      .maybeSingle<Brand>();

    if (!brand) {
      return NextResponse.json({ error: "Brand not found." }, { status: 404 });
    }

    if (!isAgency) {
      // Strict client check: own brand AND only allowed when beta client cadence is unlocked
      if (context.profile.brand_id !== brand.id) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const existingAI = parseBrandAISettings(brand.settings);
      if (!existingAI.client_auto_generate_enabled) {
        return NextResponse.json(
          {
            error:
              "Automated brand AI generation is managed internally during beta.",
          },
          { status: 403 },
        );
      }

      const incomingAI = body.brandAISettings ?? {};
      const nextAI = parseBrandAISettings({
        ai: {
          ...existingAI,
          research_cadence: incomingAI.research_cadence ?? existingAI.research_cadence,
          analytics_cadence:
            incomingAI.analytics_cadence ?? existingAI.analytics_cadence,
          delivery_day: incomingAI.delivery_day ?? existingAI.delivery_day,
          report_tone: incomingAI.report_tone ?? existingAI.report_tone,
        },
      });

      const nextSettings = { ...(brand.settings ?? {}), ai: nextAI };
      const { error } = await supabase
        .from("brands")
        .update({ settings: nextSettings })
        .eq("id", brand.id);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      revalidateTag("brands", "max");
      return NextResponse.json({ ok: true, brandAISettings: nextAI });
    }

    // Internal agency brand update
    const existingAI = parseBrandAISettings(brand.settings);
    const incomingAI = body.brandAISettings ?? {};

    // Admin-only AI kill switch & beta client unlock switch
    const nextAiEnabled = isAdmin
      ? incomingAI.ai_enabled !== undefined
        ? Boolean(incomingAI.ai_enabled)
        : existingAI.ai_enabled
      : existingAI.ai_enabled;

    const nextClientAutoGen = isAdmin
      ? incomingAI.client_auto_generate_enabled !== undefined
        ? Boolean(incomingAI.client_auto_generate_enabled)
        : existingAI.client_auto_generate_enabled
      : existingAI.client_auto_generate_enabled;

    const mergedAI = parseBrandAISettings({
      ai: {
        ...existingAI,
        ...incomingAI,
        ai_enabled: nextAiEnabled,
        client_auto_generate_enabled: nextClientAutoGen,
      },
    });

    const d = body.brandDetails ?? {};
    const nextSettings = {
      ...(brand.settings ?? {}),
      ...(d.brand_accent ? { brand_accent: d.brand_accent } : {}),
      ...(d.default_platform ? { default_platform: d.default_platform } : {}),
      ai: mergedAI,
    };

    const { data: updatedBrand, error } = await supabase
      .from("brands")
      .update({
        ...(d.name?.trim() ? { name: d.name.trim() } : {}),
        ...(d.industry !== undefined ? { industry: d.industry || null } : {}),
        ...(d.website_url !== undefined
          ? { website_url: d.website_url || null }
          : {}),
        ...(d.logo_url !== undefined ? { logo_url: d.logo_url || null } : {}),
        settings: nextSettings,
      })
      .eq("id", brand.id)
      .select("*")
      .single<Brand>();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    revalidateTag("brands", "max");

    await recordActivityNotification({
      brandId: brand.id,
      actorId: context.userId,
      actorEmail: context.email,
      eventType: "integration_updated",
      title: `Updated settings for ${brand.name}`,
      description: `AI ${mergedAI.ai_enabled ? "enabled" : "disabled by Admin"} • Cadence: ${mergedAI.research_cadence}`,
      metadata: { brandSlug: brand.slug },
    });

    return NextResponse.json({
      ok: true,
      brand: updatedBrand,
      brandAISettings: mergedAI,
    });
  }

  return NextResponse.json({ error: "Invalid settings scope." }, { status: 400 });
}
