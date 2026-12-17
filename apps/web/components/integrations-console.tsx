"use client";

import { useState, useTransition } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FolderOpen,
  Loader2,
  Mail,
  PlugZap,
  RefreshCw,
  Save,
  Share2,
} from "lucide-react";
import { saveIntegrationConfigAction } from "@/app/(internal)/[brandSlug]/actions";
import type { BrandIntegration } from "@/types/database";

interface IntegrationsConsoleProps {
  brandSlug: string;
  brandName: string;
  googleOAuthConfigured: boolean;
  googleIntegration: BrandIntegration | null;
  metaIntegration: BrandIntegration | null;
  flashMessage?: string | null;
  flashError?: string | null;
}

export function IntegrationsConsole({
  brandSlug,
  brandName,
  googleOAuthConfigured,
  googleIntegration,
  metaIntegration,
  flashMessage,
  flashError,
}: IntegrationsConsoleProps) {
  const gConfig = (googleIntegration?.config ?? {}) as {
    calendar_id?: string;
    drive_root_folder_id?: string;
    drive_root_folder_url?: string;
    drive_platform_folder_url?: string;
    notification_emails?: string[];
    auto_sync_calendar?: boolean;
    auto_email_reports?: boolean;
  };
  const mConfig = (metaIntegration?.config ?? {}) as {
    ig_business_account_id?: string;
  };

  const [calendarId, setCalendarId] = useState(
    gConfig.calendar_id ?? "primary",
  );
  const [driveRootFolderId, setDriveRootFolderId] = useState(
    gConfig.drive_root_folder_id ?? "",
  );
  const [brandDriveUrl, setBrandDriveUrl] = useState(
    gConfig.drive_root_folder_url ?? "",
  );
  const [notificationEmails, setNotificationEmails] = useState(
    (gConfig.notification_emails ?? []).join(", "),
  );
  const [autoSyncCalendar, setAutoSyncCalendar] = useState(
    gConfig.auto_sync_calendar !== false,
  );
  const [autoEmailReports, setAutoEmailReports] = useState(
    gConfig.auto_email_reports !== false,
  );

  const [igAccountId, setIgAccountId] = useState(
    mConfig.ig_business_account_id ?? "",
  );
  const [metaAccessToken, setMetaAccessToken] = useState("");
  const [statusNotice, setStatusNotice] = useState<string | null>(
    flashMessage ?? null,
  );
  const [errorNotice, setErrorNotice] = useState<string | null>(
    flashError ?? null,
  );
  const [isSyncingMeta, setIsSyncingMeta] = useState(false);
  const [isSettingUpDrive, setIsSettingUpDrive] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSaveGoogleConfig() {
    setErrorNotice(null);
    setStatusNotice(null);
    const parsedEmails = notificationEmails
      .split(",")
      .map((e) => e.trim())
      .filter(Boolean);

    startTransition(async () => {
      const res = await saveIntegrationConfigAction(
        brandSlug,
        "google_workspace",
        {
          calendar_id: calendarId.trim() || "primary",
          drive_root_folder_id: driveRootFolderId.trim() || null,
          notification_emails: parsedEmails,
          auto_sync_calendar: autoSyncCalendar,
          auto_email_reports: autoEmailReports,
        },
      );
      if (!res.ok) {
        setErrorNotice(res.error ?? "Failed saving Google Workspace settings.");
        return;
      }
      setStatusNotice("Saved Google Workspace integration settings.");
    });
  }

  function handleSaveMetaConfig() {
    setErrorNotice(null);
    setStatusNotice(null);
    startTransition(async () => {
      const res = await saveIntegrationConfigAction(
        brandSlug,
        "meta",
        { ig_business_account_id: igAccountId.trim() || null },
        metaAccessToken || null,
      );
      if (!res.ok) {
        setErrorNotice(res.error ?? "Failed saving Meta configuration.");
        return;
      }
      setMetaAccessToken("");
      setStatusNotice("Saved Meta Instagram integration settings.");
    });
  }

  async function handleSetupDriveFolder() {
    setErrorNotice(null);
    setStatusNotice(null);
    setIsSettingUpDrive(true);
    try {
      const res = await fetch("/api/integrations/google/setup-platform-drive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandSlug }),
      });
      const data = (await res.json().catch(() => null)) as {
        brandFolderId?: string;
        brandFolderUrl?: string;
        error?: string;
      } | null;
      if (!res.ok) {
        setErrorNotice(data?.error ?? "Failed setting up TAThouse Drive folder.");
        return;
      }
      if (data?.brandFolderId) setDriveRootFolderId(data.brandFolderId);
      if (data?.brandFolderUrl) setBrandDriveUrl(data.brandFolderUrl);
      setStatusNotice(
        `Google Drive folder ready: TAThouse / ${brandName}`,
      );
    } catch {
      setErrorNotice("Network error setting up Google Drive folder.");
    } finally {
      setIsSettingUpDrive(false);
    }
  }

  async function handleSyncMetaNow() {
    setErrorNotice(null);
    setStatusNotice(null);
    setIsSyncingMeta(true);
    try {
      const res = await fetch("/api/integrations/meta/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandSlug }),
      });
      const data = (await res.json().catch(() => null)) as {
        postsSynced?: number;
        totalLikes?: number;
        error?: string;
      } | null;
      if (!res.ok) {
        setErrorNotice(data?.error ?? "Meta Graph API sync failed.");
        return;
      }
      setStatusNotice(
        `Synced ${data?.postsSynced ?? 0} Instagram posts (${data?.totalLikes ?? 0} total likes) into Reports.`,
      );
    } catch {
      setErrorNotice("Network error triggering Meta sync.");
    } finally {
      setIsSyncingMeta(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          {brandName} — Workspace &amp; Social Integrations
        </h1>
        <p className="text-sm text-slate-600">
          Agency-only backend connections for Google Calendar sync, Google Drive
          folder automation, Gemini report emails, and Meta Graph analytics.
        </p>
      </div>

      {statusNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {errorNotice && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
          <span>{errorNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Google Workspace Panel */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  Google Workspace
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    googleIntegration?.status === "connected"
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {googleIntegration?.status === "connected"
                    ? "Connected"
                    : "Not Connected"}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Calendar auto-sync, Drive asset folder creation, and automated
                AI report emails via Gmail.
              </p>
            </div>

            <a
              href={`/api/integrations/google/connect?brandSlug=${encodeURIComponent(brandSlug)}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition shrink-0"
            >
              <PlugZap className="h-3.5 w-3.5 text-emerald-400" />
              {googleIntegration?.status === "connected"
                ? "Reconnect Google"
                : "Connect Google Workspace"}
            </a>
          </div>

          {!googleOAuthConfigured && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
              Add <code className="font-mono">GOOGLE_OAUTH_CLIENT_ID</code> and{" "}
              <code className="font-mono">GOOGLE_OAUTH_CLIENT_SECRET</code> to{" "}
              <code className="font-mono">apps/web/.env.local</code> to enable
              live Google OAuth authorization.
            </div>
          )}

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1 inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                Google Calendar ID
              </label>
              <input
                type="text"
                value={calendarId}
                onChange={(e) => setCalendarId(e.target.value)}
                placeholder="primary or c_123...@group.calendar.google.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-medium text-slate-700 inline-flex items-center gap-1.5">
                  <FolderOpen className="h-3.5 w-3.5 text-sky-600" />
                  Google Drive Brand Folder (TAThouse / {brandName})
                </label>
                {brandDriveUrl && (
                  <a
                    href={brandDriveUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700 hover:text-sky-600"
                  >
                    Open Folder
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
              <input
                type="text"
                value={driveRootFolderId}
                onChange={(e) => setDriveRootFolderId(e.target.value)}
                placeholder="Auto-created inside TAThouse/<Brand> upon Google connect"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1 inline-flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-sky-600" />
                Report Digest Emails (comma-separated)
              </label>
              <input
                type="text"
                value={notificationEmails}
                onChange={(e) => setNotificationEmails(e.target.value)}
                placeholder="founder@betternutrition.in, lead@tathouse.co"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSyncCalendar}
                  onChange={(e) => setAutoSyncCalendar(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600"
                />
                Auto-sync scheduled content dates to Google Calendar
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoEmailReports}
                  onChange={(e) => setAutoEmailReports(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600"
                />
                Send automated Gemini AI email digest when client reports publish
              </label>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={isSettingUpDrive || googleIntegration?.status !== "connected"}
              onClick={handleSetupDriveFolder}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {isSettingUpDrive ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FolderOpen className="h-3.5 w-3.5 text-sky-600" />
              )}
              Setup TAThouse/{brandName} Drive Folder
            </button>

            <button
              type="button"
              disabled={isPending}
              onClick={handleSaveGoogleConfig}
              className="inline-flex items-center gap-1.5 rounded-lg bg-stage-solid-brand px-4 py-2 text-xs font-semibold text-stage-badge-ink hover:bg-stage-solid-brand-strong disabled:opacity-50"
            >
              {isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Save Google Settings
            </button>
          </div>
        </section>

        {/* Meta / Instagram Business Panel */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5 flex flex-col justify-between">
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-slate-900">
                    Meta (Instagram Business)
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      metaIntegration?.status === "connected"
                        ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                        : metaIntegration?.status === "error"
                          ? "bg-rose-50 text-rose-700 border border-rose-200"
                          : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {metaIntegration?.status ?? "disconnected"}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Pull live Instagram post engagement &amp; permalinks via Meta
                  Graph API v21.0 straight into Weekly Analytics reports.
                </p>
              </div>

              <button
                type="button"
                disabled={isSyncingMeta}
                onClick={handleSyncMetaNow}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 shrink-0"
              >
                {isSyncingMeta ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5 text-emerald-600" />
                )}
                Sync IG Insights Now
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1 inline-flex items-center gap-1.5">
                  <Share2 className="h-3.5 w-3.5 text-pink-600" />
                  Instagram Business Account ID
                </label>
                <input
                  type="text"
                  value={igAccountId}
                  onChange={(e) => setIgAccountId(e.target.value)}
                  placeholder="e.g. 17841400000000000"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Meta Graph Long-Lived Access Token (stored server-only)
                </label>
                <input
                  type="password"
                  value={metaAccessToken}
                  onChange={(e) => setMetaAccessToken(e.target.value)}
                  placeholder={
                    metaIntegration?.status === "connected"
                      ? "Token saved (leave blank to keep existing)"
                      : "Paste EAAG... Page/IG token"
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {metaIntegration?.last_synced_at && (
                <p className="text-xs text-slate-500">
                  Last synced:{" "}
                  {new Date(metaIntegration.last_synced_at).toLocaleString()}
                </p>
              )}
              {metaIntegration?.last_error && (
                <p className="text-xs text-rose-700 bg-rose-50 rounded-lg p-2 border border-rose-200">
                  Last error: {metaIntegration.last_error}
                </p>
              )}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex justify-end">
            <button
              type="button"
              disabled={isPending}
              onClick={handleSaveMetaConfig}
              className="inline-flex items-center gap-1.5 rounded-lg bg-stage-solid-brand px-4 py-2 text-xs font-semibold text-stage-badge-ink hover:bg-stage-solid-brand-strong disabled:opacity-50"
            >
              {isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Save Meta Settings
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
