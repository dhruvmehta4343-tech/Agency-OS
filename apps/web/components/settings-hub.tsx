"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bot,
  Building2,
  CheckCircle2,
  Loader2,
  Monitor,
  Moon,
  PlugZap,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Sun,
  UserPlus,
  Users,
} from "lucide-react";
import { ImageDropzone } from "@/components/image-dropzone";
import { IntegrationsConsole } from "@/components/integrations-console";
import { TAThouseLogo } from "@/components/tathouse-logo";
import { useTheme } from "@/components/theme-provider";
import type { ConvertedWebPResult } from "@/lib/image-webp";
import {
  OWNER_ADMIN_EMAIL,
  parseBrandAISettings,
  parseUserPreferences,
} from "@/lib/settings";
import type {
  AICadence,
  Brand,
  BrandIntegration,
  DeliveryDay,
  PlatformSettings,
  Profile,
  ReportTone,
  ThemeMode,
  UserRole,
} from "@/types/database";

type SettingsTab = "appearance" | "brand" | "ai" | "integrations" | "admin";

interface SettingsHubProps {
  mode: "global_internal" | "brand_internal" | "client_portal";
  initialTab?: string;
  userRole: UserRole;
  userEmail: string;
  initialPreferences?: Partial<ReturnType<typeof parseUserPreferences>>;
  brand?: Brand | null;
  allBrands?: Array<Pick<Brand, "id" | "slug" | "name">>;
  platformSettings?: PlatformSettings | null;
  googleOAuthConfigured?: boolean;
  googleIntegration?: BrandIntegration | null;
  metaIntegration?: BrandIntegration | null;
  flashMessage?: string | null;
  flashError?: string | null;
}

export function SettingsHub({
  mode,
  initialTab,
  userRole,
  userEmail,
  initialPreferences,
  brand,
  allBrands = [],
  platformSettings,
  googleOAuthConfigured = false,
  googleIntegration = null,
  metaIntegration = null,
  flashMessage,
  flashError,
}: SettingsHubProps) {
  const router = useRouter();
  const isAgency = mode !== "client_portal";
  const isAdmin = userRole === "agency_admin";
  const { setTheme: applyClientTheme } = useTheme();

  const defaultTab: SettingsTab = (() => {
    if (
      initialTab === "integrations" ||
      initialTab === "brand" ||
      initialTab === "ai" ||
      initialTab === "appearance" ||
      initialTab === "admin"
    ) {
      if (initialTab === "admin" && !isAdmin) return "appearance";
      if (initialTab === "integrations" && (!isAgency || !brand)) return "appearance";
      return initialTab;
    }
    return brand && isAgency ? "brand" : "appearance";
  })();

  const [activeTab, setActiveTab] = useState<SettingsTab>(defaultTab);
  const [notice, setNotice] = useState<string | null>(flashMessage ?? null);
  const [error, setError] = useState<string | null>(flashError ?? null);
  const [saving, setSaving] = useState(false);
  const [trainingWebsite, setTrainingWebsite] = useState(false);

  // User Preferences state
  const initPrefs = parseUserPreferences(initialPreferences);
  const [theme, setTheme] = useState<ThemeMode>(initPrefs.theme);
  const [defaultLanding, setDefaultLanding] = useState<"resume_last" | "home">(
    initPrefs.default_landing,
  );
  const [compactDensity, setCompactDensity] = useState(initPrefs.compact_density);
  const [emailAlerts, setEmailAlerts] = useState(initPrefs.email_login_alerts);

  // Brand Details & AI state
  const initAI = parseBrandAISettings(brand?.settings);
  const [brandName, setBrandName] = useState(brand?.name ?? "");
  const [brandIndustry, setBrandIndustry] = useState(brand?.industry ?? "");
  const [brandWebsite, setBrandWebsite] = useState(brand?.website_url ?? "");
  const [brandLogoUrl, setBrandLogoUrl] = useState(brand?.logo_url ?? "");
  const [aiEnabled, setAiEnabled] = useState(initAI.ai_enabled);
  const [clientAutoGen, setClientAutoGen] = useState(
    initAI.client_auto_generate_enabled,
  );
  const [researchCadence, setResearchCadence] = useState<AICadence>(
    initAI.research_cadence,
  );
  const [analyticsCadence, setAnalyticsCadence] = useState<AICadence>(
    initAI.analytics_cadence,
  );
  const [deliveryDay, setDeliveryDay] = useState<DeliveryDay>(
    initAI.delivery_day,
  );
  const [reportTone, setReportTone] = useState<ReportTone>(initAI.report_tone);
  const [autoPublishPortal, setAutoPublishPortal] = useState(
    initAI.auto_publish_to_portal,
  );
  const [enforceCompliance, setEnforceCompliance] = useState(
    initAI.enforce_compliance_gate,
  );

  // Platform Settings state (Admin)
  const [allowInternalCreate, setAllowInternalCreate] = useState(
    platformSettings?.allow_internal_brand_creation ?? true,
  );
  const [defaultGlobalCadence, setDefaultGlobalCadence] = useState<AICadence>(
    platformSettings?.default_ai_cadence ?? "weekly",
  );
  const [globalEmails, setGlobalEmails] = useState(
    (platformSettings?.global_notification_emails ?? []).join(", "),
  );

  // Admin Users & Role Access state
  const [usersLoading, setUsersLoading] = useState(false);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [adminBrands, setAdminBrands] = useState<
    Array<Pick<Brand, "id" | "slug" | "name">>
  >(allBrands);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<UserRole>("agency_member");
  const [inviteBrandId, setInviteBrandId] = useState(allBrands[0]?.id ?? "");

  const loadAdminUsers = useCallback(async () => {
    if (!isAdmin) return;
    setUsersLoading(true);
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        profiles?: Profile[];
        brands?: Array<Pick<Brand, "id" | "slug" | "name">>;
      };
      setProfiles(data.profiles ?? []);
      if (data.brands) {
        setAdminBrands(data.brands);
        if (!inviteBrandId && data.brands[0]) {
          setInviteBrandId(data.brands[0].id);
        }
      }
    } finally {
      setUsersLoading(false);
    }
  }, [isAdmin, inviteBrandId]);

  useEffect(() => {
    if (activeTab === "admin" && isAdmin) {
      void loadAdminUsers();
    }
  }, [activeTab, isAdmin, loadAdminUsers]);

  async function uploadLogoToSupabase(
    converted: ConvertedWebPResult,
  ): Promise<string> {
    const formData = new FormData();
    formData.append("file", converted.blob, converted.fileName);
    formData.append("slug", brand?.slug ?? "brand");
    const res = await fetch("/api/brands/upload-logo", {
      method: "POST",
      body: formData,
    });
    const data = (await res.json().catch(() => null)) as {
      url?: string;
      error?: string;
    } | null;
    if (!res.ok || !data?.url) {
      throw new Error(data?.error ?? "Logo upload failed.");
    }
    return data.url;
  }

  async function saveUserPreferences(overrideTheme?: ThemeMode) {
    const nextTheme = overrideTheme ?? theme;
    setSaving(true);
    setNotice(null);
    setError(null);
    applyClientTheme(nextTheme);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "user",
          userPreferences: {
            theme: nextTheme,
            default_landing: defaultLanding,
            compact_density: compactDensity,
            email_login_alerts: emailAlerts,
          },
        }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setError(data?.error ?? "Failed saving preferences.");
        return;
      }
      setNotice("Saved personal appearance & startup preferences.");
    } finally {
      setSaving(false);
    }
  }

  async function saveBrandAndAISettings() {
    if (!brand) return;
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "brand",
          brandSlug: brand.slug,
          brandDetails: isAgency
            ? {
                name: brandName,
                industry: brandIndustry,
                website_url: brandWebsite,
                logo_url: brandLogoUrl,
              }
            : undefined,
          brandAISettings: {
            ai_enabled: aiEnabled,
            client_auto_generate_enabled: clientAutoGen,
            research_cadence: researchCadence,
            analytics_cadence: analyticsCadence,
            delivery_day: deliveryDay,
            report_tone: reportTone,
            auto_publish_to_portal: autoPublishPortal,
            enforce_compliance_gate: enforceCompliance,
          },
        }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setError(data?.error ?? "Failed updating brand settings.");
        return;
      }
      setNotice(`Saved settings for ${brandName || brand.name}.`);
    } finally {
      setSaving(false);
    }
  }

  async function handleTrainFromWebsite() {
    if (!brand) return;
    const trimmed = brandWebsite.trim();
    if (!trimmed) {
      setError("Enter a website or Instagram URL first before training AI.");
      return;
    }
    setTrainingWebsite(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch(`/api/brands/${brand.slug}/train-website`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          websiteUrl: trimmed,
          overwriteLogo: !brandLogoUrl,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        result?: {
          logoUrl?: string | null;
          logoUpdated?: boolean;
          message?: string;
        };
      } | null;

      if (!res.ok) {
        setError(
          data?.error ??
            "Could not train from that URL right now. You can add Brand Docs manually.",
        );
        return;
      }

      if (data?.result?.logoUpdated && data.result.logoUrl) {
        setBrandLogoUrl(data.result.logoUrl);
      }
      setNotice(
        data?.result?.message ??
          "Website intelligence, pillars, and compliance rules updated.",
      );
      router.refresh();
    } finally {
      setTrainingWebsite(false);
    }
  }

  async function savePlatformDefaults() {
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "platform",
          platformSettings: {
            allow_internal_brand_creation: allowInternalCreate,
            default_ai_cadence: defaultGlobalCadence,
            global_notification_emails: globalEmails
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          },
        }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setError(data?.error ?? "Failed saving global platform settings.");
        return;
      }
      setNotice("Saved Global Platform & Governance settings.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddUser() {
    if (!inviteEmail.trim()) return;
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: inviteEmail.trim(),
          role: inviteRole,
          brandId: inviteBrandId || undefined,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        appliedImmediately?: boolean;
      } | null;
      if (!res.ok) {
        setError(data?.error ?? "Failed adding user.");
        return;
      }
      setInviteEmail("");
      setNotice(
        data?.appliedImmediately
          ? "Role updated immediately for existing user."
          : "User invited - role applies automatically on their Google Sign-In.",
      );
      await loadAdminUsers();
    } finally {
      setSaving(false);
    }
  }

  async function handleRoleChange(profileId: string, nextRole: UserRole) {
    setNotice(null);
    setError(null);
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profileId,
        role: nextRole,
        brandId: nextRole === "client" ? adminBrands[0]?.id ?? null : null,
      }),
    });
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) {
      setError(data?.error ?? "Could not change user role.");
      return;
    }
    setNotice("Updated user role.");
    await loadAdminUsers();
  }

  const tabs: Array<{ id: SettingsTab; label: string; icon: typeof Sun }> = [
    ...(brand && isAgency
      ? [
          { id: "brand" as const, label: "Brand & Logo", icon: Building2 },
          { id: "ai" as const, label: "AI & Cadence", icon: Sparkles },
          { id: "integrations" as const, label: "Integrations", icon: PlugZap },
        ]
      : []),
    ...(brand && !isAgency
      ? [{ id: "ai" as const, label: "AI Preferences", icon: Bot }]
      : []),
    { id: "appearance", label: "Appearance & Startup", icon: Sun },
    ...(isAdmin
      ? [{ id: "admin" as const, label: "Platform & Admin Security", icon: ShieldCheck }]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {mode === "global_internal" && (
            <Link
              href="/home"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline mb-2"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to All Brands Home
            </Link>
          )}
          <div className="flex items-center gap-3">
            {!brand && <TAThouseLogo variant="adaptive" size="md" />}
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {brand ? `${brand.name} - Settings` : "TAThouse Platform Settings"}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Configure personal appearance, brand AI cadence, Workspace integrations, and security access.
              </p>
            </div>
          </div>
        </div>

        <span className="rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          {userEmail} ({userRole.replace("_", " ")})
        </span>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-900/50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-900/50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition ${
                active
                  ? "bg-stage-solid-brand text-stage-badge-ink shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Appearance & Personal Preferences */}
      {activeTab === "appearance" && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-6 max-w-2xl">
          <div>
            <h2 className="text-base font-bold">Theme &amp; Personal Preferences</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Saved specifically for your account across refreshes and devices.
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Color Theme
            </label>
            <div className="grid grid-cols-3 gap-3">
              {[
                { id: "light" as const, label: "Light", icon: Sun },
                { id: "dark" as const, label: "Dark", icon: Moon },
                { id: "system" as const, label: "System", icon: Monitor },
              ].map((opt) => {
                const Icon = opt.icon;
                const selected = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setTheme(opt.id);
                      void saveUserPreferences(opt.id);
                    }}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-3.5 text-xs font-semibold transition ${
                      selected
                        ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                        : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {isAgency && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Fresh Login Landing Page
              </label>
              <select
                value={defaultLanding}
                onChange={(e) =>
                  setDefaultLanding(e.target.value as "resume_last" | "home")
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="home">
                  Show All Brands Homepage on login (open/refresh still resumes last brand)
                </option>
                <option value="resume_last">
                  Always jump straight to my last active brand
                </option>
              </select>
            </div>
          )}

          <div className="space-y-2.5">
            <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={compactDensity}
                onChange={(e) => setCompactDensity(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600"
              />
              Use compact board spacing on desktop
            </label>
            <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={emailAlerts}
                onChange={(e) => setEmailAlerts(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600"
              />
              Receive workspace &amp; digest email notifications
            </label>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveUserPreferences()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-stage-solid-brand px-4 py-2 text-xs font-semibold text-stage-badge-ink hover:bg-stage-solid-brand-strong disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <Save className="h-3.5 w-3.5" />}
              Save Preferences
            </button>
          </div>
        </section>
      )}

      {/* Tab 2: Brand Identity & WebP Logo */}
      {activeTab === "brand" && brand && isAgency && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-5 max-w-2xl">
          <div>
            <h2 className="text-base font-bold">Brand Profile &amp; Logo</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Displayed across the Internal Homepage, Share links, and Client Portal.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Brand Name
              </label>
              <input
                type="text"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Industry
              </label>
              <input
                type="text"
                value={brandIndustry}
                onChange={(e) => setBrandIndustry(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Website or Instagram URL
            </label>
            <input
              type="text"
              inputMode="url"
              value={brandWebsite}
              onChange={(e) => setBrandWebsite(e.target.value)}
              placeholder="https://brand.com or https://instagram.com/handle"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            {typeof (brand.settings as Record<string, unknown>)?.ai_training ===
              "object" &&
              (brand.settings as Record<string, unknown>).ai_training !== null && (
                <p className="mt-1.5 text-[11px] text-emerald-700 dark:text-emerald-400">
                  {String(
                    (
                      (brand.settings as Record<string, unknown>)
                        .ai_training as Record<string, unknown>
                    ).note ?? "",
                  )}
                </p>
              )}
          </div>

          <ImageDropzone
            value={brandLogoUrl}
            onChange={(url) => setBrandLogoUrl(url)}
            uploadToServer={uploadLogoToSupabase}
            maxDimension={512}
            label="Brand Logo (auto-converted to WebP)"
            helperText="Optional. Drag and drop on desktop or tap to select on mobile."
          />

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              disabled={trainingWebsite || !brandWebsite.trim()}
              onClick={() => void handleTrainFromWebsite()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/50 px-3.5 py-2 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50 disabled:opacity-50 transition"
            >
              {trainingWebsite ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              {trainingWebsite
                ? "Scraping & Training AI..."
                : "Train AI, Logo & Compliance from URL"}
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => void saveBrandAndAISettings()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-stage-solid-brand px-4 py-2 text-xs font-semibold text-stage-badge-ink hover:bg-stage-solid-brand-strong disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <Save className="h-3.5 w-3.5" />}
              Save Brand Details
            </button>
          </div>
        </section>
      )}

      {/* Tab 3: AI & Report Cadence Settings */}
      {activeTab === "ai" && brand && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-5 max-w-2xl">
          <div>
            <h2 className="text-base font-bold">
              AI Research, Reports &amp; Controls
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isAgency
                ? "Customize AI report cadence, tone, beta automation scope, or toggle AI per brand."
                : clientAutoGen
                  ? "Adjust how often research & analytics insights are prepared for your brand."
                  : "During beta, automated report generation & digest emails are managed internally. You can ask the AI Assistant anytime for on-demand answers."}
            </p>
          </div>

          {(isAgency || clientAutoGen) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Research Report Cadence
                </label>
                <select
                  value={researchCadence}
                  onChange={(e) =>
                    setResearchCadence(e.target.value as AICadence)
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="weekly">Weekly</option>
                  <option value="biweekly">Bi-weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Analytics Report Cadence
                </label>
                <select
                  value={analyticsCadence}
                  onChange={(e) =>
                    setAnalyticsCadence(e.target.value as AICadence)
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="weekly">Weekly</option>
                  <option value="biweekly">Bi-weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Preferred Delivery Day
                </label>
                <select
                  value={deliveryDay}
                  onChange={(e) => setDeliveryDay(e.target.value as DeliveryDay)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm capitalize"
                >
                  {[
                    "monday",
                    "tuesday",
                    "wednesday",
                    "thursday",
                    "friday",
                    "saturday",
                    "sunday",
                  ].map((d) => (
                    <option key={d} value={d}>
                      {d.charAt(0).toUpperCase() + d.slice(1)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Report Style / Depth
                </label>
                <select
                  value={reportTone}
                  onChange={(e) => setReportTone(e.target.value as ReportTone)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="executive_concise">Executive Concise</option>
                  <option value="detailed_analyst">Detailed Analyst</option>
                  <option value="action_first">Action-First Checklist</option>
                </select>
              </div>
            </div>
          )}

          {isAgency && (
            <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4">
              <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoPublishPortal}
                  onChange={(e) => setAutoPublishPortal(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600"
                />
                Auto-publish internal reports straight to Client Portal (off in beta by default)
              </label>

              <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enforceCompliance}
                  onChange={(e) => setEnforceCompliance(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600"
                />
                Enforce brand compliance check warnings inside Script Editor
              </label>

              {isAdmin && (
                <>
                  <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2.5">
                    <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                      Admin Controls
                    </p>
                    <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={aiEnabled}
                        onChange={(e) => setAiEnabled(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      Enable AI features for {brand.name} (uncheck to disable &amp; hide all AI tools for this brand)
                    </label>

                    <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={clientAutoGen}
                        onChange={(e) => setClientAutoGen(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      Unlock Client AI Cadence and Auto-Generation Settings (enable after beta)
                    </label>
                  </div>
                </>
              )}
            </div>
          )}

          {(isAgency || clientAutoGen) && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveBrandAndAISettings()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-stage-solid-brand px-4 py-2 text-xs font-semibold text-stage-badge-ink hover:bg-stage-solid-brand-strong disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <Save className="h-3.5 w-3.5" />}
                Save AI Settings
              </button>
            </div>
          )}
        </section>
      )}

      {/* Tab 4: Integrations Console (moved into Settings) */}
      {activeTab === "integrations" && brand && isAgency && (
        <IntegrationsConsole
          brandSlug={brand.slug}
          brandName={brand.name}
          googleOAuthConfigured={googleOAuthConfigured}
          googleIntegration={googleIntegration}
          metaIntegration={metaIntegration}
          flashMessage={flashMessage}
          flashError={flashError}
        />
      )}

      {/* Tab 5: Admin Platform Governance & Role Security */}
      {activeTab === "admin" && isAdmin && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-4 max-w-3xl">
            <div>
              <h2 className="text-base font-bold">Global Platform Governance</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Platform-wide rules managed exclusively by Admins.
              </p>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={allowInternalCreate}
                onChange={(e) => setAllowInternalCreate(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600"
              />
              Allow all internal team members (not just Admins) to create new brands
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Default AI Cadence for New Brands
                </label>
                <select
                  value={defaultGlobalCadence}
                  onChange={(e) =>
                    setDefaultGlobalCadence(e.target.value as AICadence)
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="weekly">Weekly</option>
                  <option value="biweekly">Bi-weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Global Admin Alert Emails
                </label>
                <input
                  type="text"
                  value={globalEmails}
                  onChange={(e) => setGlobalEmails(e.target.value)}
                  placeholder="dhruvmehta4343@gmail.com"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={() => void savePlatformDefaults()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-stage-solid-brand px-4 py-2 text-xs font-semibold text-stage-badge-ink hover:bg-stage-solid-brand-strong disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                Save Global Rules
              </button>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-5 max-w-3xl">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-600" />
              <div>
                <h2 className="text-base font-bold">
                  Internal Team, Admins &amp; User Roles
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add people by Gmail and assign Internal Member or Admin roles.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="teammate@gmail.com"
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as UserRole)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-medium"
              >
                <option value="agency_member">Internal User</option>
                <option value="agency_admin">Admin</option>
                <option value="client">External Client</option>
              </select>
              {inviteRole === "client" && adminBrands.length > 0 && (
                <select
                  value={inviteBrandId}
                  onChange={(e) => setInviteBrandId(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-medium"
                >
                  {adminBrands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                disabled={saving || !inviteEmail.trim()}
                onClick={() => void handleAddUser()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-stage-solid-brand px-4 py-2 text-xs font-semibold text-stage-badge-ink hover:bg-stage-solid-brand-strong disabled:opacity-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Add User
              </button>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
              {usersLoading ? (
                <div className="p-4 text-center text-xs text-slate-400">
                  Loading users…
                </div>
              ) : (
                profiles.map((p) => {
                  const isOwner = p.email?.toLowerCase() === OWNER_ADMIN_EMAIL;
                  return (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {p.full_name || p.email || "Unnamed User"}{" "}
                          {isOwner && (
                            <span className="ml-1 rounded-full bg-emerald-100 dark:bg-emerald-950 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                              Owner Admin
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {p.email}
                        </p>
                      </div>

                      <select
                        disabled={isOwner}
                        value={p.role}
                        onChange={(e) =>
                          void handleRoleChange(p.id, e.target.value as UserRole)
                        }
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium disabled:opacity-60"
                      >
                        <option value="agency_admin">Admin</option>
                        <option value="agency_member">Internal User</option>
                        <option value="client">Client</option>
                      </select>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
