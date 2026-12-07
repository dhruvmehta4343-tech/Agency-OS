import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  Brand,
  BrandAISettings,
  BrandDoc,
  PlatformSettings,
  UserPreferences,
} from "@/types/database";

export const OWNER_ADMIN_EMAIL = "dhruvmehta4343@gmail.com";

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  theme: "light",
  default_landing: "resume_last",
  compact_density: false,
  email_login_alerts: true,
};

export const DEFAULT_BRAND_AI_SETTINGS: BrandAISettings = {
  ai_enabled: true,
  client_auto_generate_enabled: false,
  research_cadence: "weekly",
  analytics_cadence: "weekly",
  delivery_day: "monday",
  report_tone: "executive_concise",
  auto_publish_to_portal: false,
  enforce_compliance_gate: true,
};

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  id: "global",
  allow_internal_brand_creation: true,
  default_ai_cadence: "weekly",
  default_theme: "light",
  default_gemini_model: null,
  global_notification_emails: [],
  updated_by: null,
  updated_at: "",
};

export function parseUserPreferences(
  raw?: Record<string, unknown> | Partial<UserPreferences> | null,
): UserPreferences {
  const src = (raw ?? {}) as Record<string, unknown>;
  const theme =
    src.theme === "dark" || src.theme === "system" || src.theme === "light"
      ? src.theme
      : DEFAULT_USER_PREFERENCES.theme;
  const landing =
    src.default_landing === "home" || src.default_landing === "resume_last"
      ? src.default_landing
      : DEFAULT_USER_PREFERENCES.default_landing;

  return {
    theme,
    default_landing: landing,
    compact_density: Boolean(src.compact_density),
    email_login_alerts:
      src.email_login_alerts === undefined
        ? DEFAULT_USER_PREFERENCES.email_login_alerts
        : Boolean(src.email_login_alerts),
  };
}

export function parseBrandAISettings(
  brandSettings?: Record<string, unknown> | null,
): BrandAISettings {
  const ai = ((brandSettings ?? {}).ai ?? {}) as Record<string, unknown>;
  const researchCadence =
    ai.research_cadence === "biweekly" ||
    ai.research_cadence === "monthly" ||
    ai.research_cadence === "weekly"
      ? ai.research_cadence
      : DEFAULT_BRAND_AI_SETTINGS.research_cadence;
  const analyticsCadence =
    ai.analytics_cadence === "biweekly" ||
    ai.analytics_cadence === "monthly" ||
    ai.analytics_cadence === "weekly"
      ? ai.analytics_cadence
      : DEFAULT_BRAND_AI_SETTINGS.analytics_cadence;
  const reportTone =
    ai.report_tone === "detailed_analyst" ||
    ai.report_tone === "action_first" ||
    ai.report_tone === "executive_concise"
      ? ai.report_tone
      : DEFAULT_BRAND_AI_SETTINGS.report_tone;
  const validDays = [
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
  ] as const;
  const deliveryDay = validDays.includes(
    ai.delivery_day as (typeof validDays)[number],
  )
    ? (ai.delivery_day as BrandAISettings["delivery_day"])
    : DEFAULT_BRAND_AI_SETTINGS.delivery_day;

  return {
    ai_enabled:
      ai.ai_enabled === undefined
        ? DEFAULT_BRAND_AI_SETTINGS.ai_enabled
        : Boolean(ai.ai_enabled),
    client_auto_generate_enabled: Boolean(ai.client_auto_generate_enabled),
    research_cadence: researchCadence,
    analytics_cadence: analyticsCadence,
    delivery_day: deliveryDay,
    report_tone: reportTone,
    auto_publish_to_portal: Boolean(ai.auto_publish_to_portal),
    enforce_compliance_gate:
      ai.enforce_compliance_gate === undefined
        ? DEFAULT_BRAND_AI_SETTINGS.enforce_compliance_gate
        : Boolean(ai.enforce_compliance_gate),
  };
}

const cachedPlatformSettings = unstable_cache(
  async (): Promise<PlatformSettings> => {
    const admin = createAdminClient();
    if (!admin) return DEFAULT_PLATFORM_SETTINGS;
    const { data } = await admin
      .from("platform_settings")
      .select("*")
      .eq("id", "global")
      .maybeSingle<PlatformSettings>();
    return data ?? DEFAULT_PLATFORM_SETTINGS;
  },
  ["tathouse-platform-settings"],
  { revalidate: 60, tags: ["platform-settings"] },
);

export async function getPlatformSettingsCached(): Promise<PlatformSettings> {
  try {
    return await cachedPlatformSettings();
  } catch {
    return DEFAULT_PLATFORM_SETTINGS;
  }
}

const cachedAllBrands = unstable_cache(
  async (): Promise<Brand[]> => {
    const admin = createAdminClient();
    if (!admin) return [];
    const { data } = await admin
      .from("brands")
      .select("*")
      .order("name", { ascending: true })
      .returns<Brand[]>();
    return data ?? [];
  },
  ["tathouse-all-brands"],
  { revalidate: 30, tags: ["brands"] },
);

export async function getAllBrandsCached(): Promise<Brand[]> {
  try {
    return await cachedAllBrands();
  } catch {
    return [];
  }
}

export function getBrandDocsCached(brandId: string): Promise<BrandDoc[]> {
  const loader = unstable_cache(
    async () => {
      const admin = createAdminClient();
      if (!admin) return [];
      const { data } = await admin
        .from("brand_docs")
        .select("*")
        .eq("brand_id", brandId)
        .order("doc_type", { ascending: true })
        .returns<BrandDoc[]>();
      return data ?? [];
    },
    ["tathouse-brand-docs", brandId],
    { revalidate: 120, tags: [`brand-docs-${brandId}`, "brand-docs"] },
  );
  return loader().catch(() => []);
}
