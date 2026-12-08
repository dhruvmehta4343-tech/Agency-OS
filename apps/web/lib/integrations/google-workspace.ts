import {
  createGeminiInteractionWithFallback,
  extractOutputText,
} from "@/lib/gemini";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { BrandIntegration, ContentItem, Report } from "@/types/database";

const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/gmail.send",
];

export function getGoogleOAuthConfig() {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() || "";
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() || "";
  return {
    clientId,
    clientSecret,
    isConfigured: Boolean(clientId && clientSecret),
  };
}

export function buildGoogleWorkspaceAuthUrl({
  origin,
  brandSlug,
  stateNonce,
}: {
  origin: string;
  brandSlug: string;
  stateNonce: string;
}): string {
  const { clientId } = getGoogleOAuthConfig();
  const redirectUri = `${origin}/api/integrations/google/callback`;
  const state = Buffer.from(
    JSON.stringify({ brandSlug, nonce: stateNonce }),
  ).toString("base64url");

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope: GOOGLE_SCOPES.join(" "),
    state,
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleWorkspaceCode({
  code,
  redirectUri,
}: {
  code: string;
  redirectUri: string;
}) {
  const { clientId, clientSecret, isConfigured } = getGoogleOAuthConfig();
  if (!isConfigured) {
    throw new Error(
      "GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET are not configured.",
    );
  }

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });

  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    error?: string;
    error_description?: string;
  };

  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description || data.error || "Google token exchange failed.",
    );
  }

  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token ?? null,
    expires_at: Date.now() + (data.expires_in ?? 3600) * 1000,
    scope: data.scope ?? "",
  };
}

async function getIntegrationClient() {
  return createAdminClient() ?? (await createClient());
}

async function getGoogleIntegrationRow(
  brandId: string,
): Promise<BrandIntegration | null> {
  const supabase = await getIntegrationClient();
  const { data } = await supabase
    .from("brand_integrations")
    .select("*")
    .eq("brand_id", brandId)
    .eq("provider", "google_workspace")
    .maybeSingle<BrandIntegration>();
  return data ?? null;
}

export async function getValidGoogleAccessToken(
  brandId: string,
): Promise<{ accessToken: string; integration: BrandIntegration } | null> {
  const integration = await getGoogleIntegrationRow(brandId);
  if (!integration || integration.status !== "connected") {
    return null;
  }

  const tokens = integration.tokens as {
    access_token?: string;
    refresh_token?: string;
    expires_at?: number;
  };

  if (
    tokens.access_token &&
    typeof tokens.expires_at === "number" &&
    tokens.expires_at > Date.now() + 60_000
  ) {
    return { accessToken: tokens.access_token, integration };
  }

  const { clientId, clientSecret, isConfigured } = getGoogleOAuthConfig();
  if (!isConfigured || !tokens.refresh_token) {
    return tokens.access_token
      ? { accessToken: tokens.access_token, integration }
      : null;
  }

  const refreshRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: tokens.refresh_token,
      grant_type: "refresh_token",
    }),
  });

  const refreshed = (await refreshRes.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!refreshRes.ok || !refreshed.access_token) {
    return null;
  }

  const updatedTokens = {
    ...tokens,
    access_token: refreshed.access_token,
    expires_at: Date.now() + (refreshed.expires_in ?? 3600) * 1000,
  };

  const supabase = await getIntegrationClient();
  await supabase
    .from("brand_integrations")
    .update({ tokens: updatedTokens })
    .eq("id", integration.id);

  return { accessToken: refreshed.access_token, integration };
}

export async function syncContentToGoogleCalendar({
  brandId,
  brandName,
  item,
}: {
  brandId: string;
  brandName: string;
  item: Pick<
    ContentItem,
    "id" | "title" | "platform" | "status" | "hook" | "scheduled_date" | "metadata"
  >;
}): Promise<{ ok: boolean; eventId?: string; skipped?: boolean; error?: string }> {
  if (!item.scheduled_date) {
    return { ok: true, skipped: true };
  }

  const auth = await getValidGoogleAccessToken(brandId);
  if (!auth) {
    return { ok: true, skipped: true };
  }

  const config = auth.integration.config as {
    calendar_id?: string;
    auto_sync_calendar?: boolean;
  };
  if (config.auto_sync_calendar === false) {
    return { ok: true, skipped: true };
  }

  const calendarId = encodeURIComponent(config.calendar_id?.trim() || "primary");
  const existingEventId =
    typeof item.metadata?.google_calendar_event_id === "string"
      ? item.metadata.google_calendar_event_id
      : null;

  const endDateObj = new Date(`${item.scheduled_date}T00:00:00Z`);
  endDateObj.setUTCDate(endDateObj.getUTCDate() + 1);
  const endDateStr = endDateObj.toISOString().slice(0, 10);

  const eventPayload = {
    summary: `[${brandName}] ${item.title}`,
    description: [
      `Platform: ${item.platform}`,
      `Stage: ${item.status}`,
      item.hook ? `Hook: ${item.hook}` : "",
      "Managed by TAThouse",
    ]
      .filter(Boolean)
      .join("\n"),
    start: { date: item.scheduled_date },
    end: { date: endDateStr },
  };

  const url = existingEventId
    ? `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events/${encodeURIComponent(existingEventId)}`
    : `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events`;

  const res = await fetch(url, {
    method: existingEventId ? "PATCH" : "POST",
    headers: {
      Authorization: `Bearer ${auth.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(eventPayload),
  });

  const data = (await res.json().catch(() => null)) as {
    id?: string;
    error?: { message?: string };
  } | null;

  if (!res.ok || !data?.id) {
    return {
      ok: false,
      error: data?.error?.message ?? "Google Calendar sync failed.",
    };
  }

  const supabase = await getIntegrationClient();
  await supabase
    .from("content_items")
    .update({
      metadata: {
        ...(item.metadata ?? {}),
        google_calendar_event_id: data.id,
      },
    })
    .eq("id", item.id)
    .eq("brand_id", brandId);

  return { ok: true, eventId: data.id };
}

async function createDriveSubfolder(
  accessToken: string,
  name: string,
  parentId?: string,
): Promise<{ id: string; webViewLink?: string }> {
  const res = await fetch(
    "https://www.googleapis.com/drive/v3/files?fields=id,webViewLink",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name,
        mimeType: "application/vnd.google-apps.folder",
        ...(parentId ? { parents: [parentId] } : {}),
      }),
    },
  );
  const data = (await res.json()) as {
    id?: string;
    webViewLink?: string;
    error?: { message?: string };
  };
  if (!res.ok || !data.id) {
    throw new Error(
      data.error?.message ?? `Failed creating Drive folder '${name}'.`,
    );
  }
  return { id: data.id, webViewLink: data.webViewLink };
}

export async function findOrCreateDriveFolder({
  accessToken,
  name,
  parentId,
}: {
  accessToken: string;
  name: string;
  parentId?: string;
}): Promise<{ id: string; webViewLink: string }> {
  const escapedName = name.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const parentClause = parentId
    ? `'${parentId}' in parents`
    : `'root' in parents`;
  const q = encodeURIComponent(
    `mimeType = 'application/vnd.google-apps.folder' and trashed = false and name = '${escapedName}' and ${parentClause}`,
  );

  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,webViewLink)&pageSize=1`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );

  if (searchRes.ok) {
    const searchData = (await searchRes.json().catch(() => null)) as {
      files?: Array<{ id: string; webViewLink?: string }>;
    } | null;
    const existing = searchData?.files?.[0];
    if (existing?.id) {
      return {
        id: existing.id,
        webViewLink:
          existing.webViewLink ||
          `https://drive.google.com/drive/folders/${existing.id}`,
      };
    }
  }

  const created = await createDriveSubfolder(accessToken, name, parentId);
  return {
    id: created.id,
    webViewLink:
      created.webViewLink ||
      `https://drive.google.com/drive/folders/${created.id}`,
  };
}

export async function setupPlatformDriveHierarchy({
  brandId,
  brandName,
}: {
  brandId: string;
  brandName: string;
}): Promise<{
  platformFolderId: string;
  platformFolderUrl: string;
  brandFolderId: string;
  brandFolderUrl: string;
}> {
  const auth = await getValidGoogleAccessToken(brandId);
  if (!auth) {
    throw new Error(
      "Google Workspace is not connected for this brand. Connect it in Integrations first.",
    );
  }

  const platformFolder = await findOrCreateDriveFolder({
    accessToken: auth.accessToken,
    name: "TAThouse",
  });

  const brandFolder = await findOrCreateDriveFolder({
    accessToken: auth.accessToken,
    name: brandName,
    parentId: platformFolder.id,
  });

  const supabase = await getIntegrationClient();
  const nextConfig = {
    ...(auth.integration.config ?? {}),
    drive_platform_folder_id: platformFolder.id,
    drive_platform_folder_url: platformFolder.webViewLink,
    drive_root_folder_id: brandFolder.id,
    drive_root_folder_url: brandFolder.webViewLink,
  };

  await supabase
    .from("brand_integrations")
    .update({
      config: nextConfig,
      last_synced_at: new Date().toISOString(),
      last_error: null,
    })
    .eq("id", auth.integration.id);

  return {
    platformFolderId: platformFolder.id,
    platformFolderUrl: platformFolder.webViewLink,
    brandFolderId: brandFolder.id,
    brandFolderUrl: brandFolder.webViewLink,
  };
}

export async function ensureContentDriveFolder({
  brandId,
  brandName,
  title,
  scheduledDate,
}: {
  brandId: string;
  brandName: string;
  title: string;
  scheduledDate?: string | null;
}) {
  const auth = await getValidGoogleAccessToken(brandId);
  if (!auth) {
    throw new Error(
      "Google Workspace is not connected for this brand. Connect it in Integrations first.",
    );
  }

  const config = auth.integration.config as {
    drive_root_folder_id?: string;
  };
  let rootParent = config.drive_root_folder_id?.trim() || undefined;
  if (!rootParent) {
    const hierarchy = await setupPlatformDriveHierarchy({ brandId, brandName });
    rootParent = hierarchy.brandFolderId;
  }
  const monthLabel = (scheduledDate || new Date().toISOString().slice(0, 7)).slice(
    0,
    7,
  );
  const safeTitle = title.replace(/[\\/]+/g, "-").slice(0, 60);
  const folderName = `${brandName} - ${monthLabel} - ${safeTitle}`;

  const itemFolder = await createDriveSubfolder(
    auth.accessToken,
    folderName,
    rootParent,
  );

  await Promise.all([
    createDriveSubfolder(auth.accessToken, "01_Raw", itemFolder.id),
    createDriveSubfolder(auth.accessToken, "02_Edited_Drafts", itemFolder.id),
    createDriveSubfolder(auth.accessToken, "03_Final", itemFolder.id),
  ]);

  return {
    folderId: itemFolder.id,
    folderUrl:
      itemFolder.webViewLink ||
      `https://drive.google.com/drive/folders/${itemFolder.id}`,
  };
}

export async function sendRawGmailMessage({
  accessToken,
  recipients,
  subject,
  body,
}: {
  accessToken: string;
  recipients: string[];
  subject: string;
  body: string;
}): Promise<{ ok: boolean; error?: string }> {
  const sanitizedRecipients = recipients
    .map((r) => r.replace(/[\r\n]/g, "").trim())
    .filter((r) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r));
  if (sanitizedRecipients.length === 0) {
    return { ok: true };
  }
  const safeSubject = subject.replace(/[\r\n]+/g, " ").trim().slice(0, 200);

  const rawEmail = [
    `To: ${sanitizedRecipients.join(", ")}`,
    `Subject: ${safeSubject}`,
    "Content-Type: text/plain; charset=utf-8",
    "",
    body,
  ].join("\r\n");

  const encodedMessage = Buffer.from(rawEmail).toString("base64url");
  const res = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw: encodedMessage }),
    },
  );

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    return {
      ok: false,
      error: `Gmail send failed (${res.status}): ${errBody.slice(0, 180)}`,
    };
  }

  return { ok: true };
}

export async function sendReportEmailDigest({
  brandId,
  brandName,
  brandSlug,
  report,
}: {
  brandId: string;
  brandName: string;
  brandSlug: string;
  report: Pick<Report, "title" | "report_type" | "summary" | "content_markdown">;
}): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const auth = await getValidGoogleAccessToken(brandId);
  if (!auth) {
    return { ok: true, skipped: true };
  }

  const config = auth.integration.config as {
    auto_email_reports?: boolean;
    notification_emails?: string[];
  };
  const recipients = Array.isArray(config.notification_emails)
    ? config.notification_emails.filter(Boolean)
    : [];

  if (config.auto_email_reports === false || recipients.length === 0) {
    return { ok: true, skipped: true };
  }

  let aiSummary = report.summary || "";
  try {
    const { interaction } = await createGeminiInteractionWithFallback({
      params: {
        input: `Summarize this ${brandName} report in 4 crisp bullet points for a client email digest:\n\nTitle: ${report.title}\n\n${report.content_markdown.slice(0, 3000)}`,
        store: false,
      },
    });
    const text = extractOutputText(interaction);
    if (text) {
      aiSummary = text;
    }
  } catch {
    // Fallback cleanly to report summary if Gemini is temporarily unavailable
  }

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
  const portalUrl = `${appUrl}/portal/${brandSlug}/reports`;

  const body = [
    `Hi ${brandName} Team,`,
    "",
    `A new ${report.report_type.replace(/_/g, " ")} report is ready in your TAThouse Client Portal:`,
    `${report.title}`,
    "",
    aiSummary || report.content_markdown.slice(0, 800),
    "",
    `View full report: ${portalUrl}`,
    "",
    "— TAThouse",
  ].join("\r\n");

  return sendRawGmailMessage({
    accessToken: auth.accessToken,
    recipients,
    subject: `[TAThouse] ${brandName} — ${report.title}`,
    body,
  });
}
