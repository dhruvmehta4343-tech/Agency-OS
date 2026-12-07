import {
  getValidGoogleAccessToken,
  sendRawGmailMessage,
} from "@/lib/integrations/google-workspace";
import { createAdminClient } from "@/lib/supabase/admin";

export type ActivityEventType =
  | "google_login"
  | "content_created"
  | "content_updated"
  | "content_deleted"
  | "script_approved"
  | "edits_requested"
  | "report_published"
  | "integration_updated"
  | "ai_content_mutation";

export interface RecordNotificationInput {
  brandId?: string | null;
  actorId?: string | null;
  actorEmail?: string | null;
  eventType: ActivityEventType;
  title: string;
  description?: string | null;
  metadata?: Record<string, unknown>;
}

function getAgencyAlertRecipients(brandConfigEmails?: unknown): string[] {
  const envEmails = (process.env.AGENCY_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim())
    .filter((e) => Boolean(e) && !e.endsWith("@agency.com"));

  const configEmails = Array.isArray(brandConfigEmails)
    ? brandConfigEmails
        .map((e) => (typeof e === "string" ? e.trim() : ""))
        .filter(Boolean)
    : [];

  return Array.from(new Set([...envEmails, ...configEmails]));
}

async function resolveBrandIdForGmailAlert(
  preferredBrandId?: string | null,
): Promise<string | null> {
  if (preferredBrandId) return preferredBrandId;

  const admin = createAdminClient();
  if (!admin) return null;
  const { data } = await admin
    .from("brand_integrations")
    .select("brand_id")
    .eq("provider", "google_workspace")
    .eq("status", "connected")
    .limit(1)
    .maybeSingle<{ brand_id: string }>();

  return data?.brand_id ?? null;
}

/**
 * Inserts an in-app activity notification and dispatches a Gmail alert when
 * Google Workspace is connected for the brand (or any connected agency brand).
 * Never throws so caller flows are not blocked by notification delivery issues.
 */
export async function recordActivityNotification(
  input: RecordNotificationInput,
): Promise<void> {
  try {
    const admin = createAdminClient();
    if (!admin) return;
    await admin.from("activity_notifications").insert({
      brand_id: input.brandId ?? null,
      actor_id: input.actorId ?? null,
      actor_email: input.actorEmail ?? null,
      event_type: input.eventType,
      title: input.title,
      description: input.description ?? null,
      metadata: input.metadata ?? {},
    });

    const targetBrandId = await resolveBrandIdForGmailAlert(input.brandId);
    if (!targetBrandId) return;

    const auth = await getValidGoogleAccessToken(targetBrandId);
    if (!auth) return;

    const config = auth.integration.config as {
      notification_emails?: string[];
    };
    const recipients = getAgencyAlertRecipients(config.notification_emails);
    if (recipients.length === 0) return;

    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://tathouse.vercel.app";

    const lines = [
      `Event: ${input.title}`,
      input.actorEmail ? `Actor: ${input.actorEmail}` : null,
      input.description ? `Details: ${input.description}` : null,
      `Time: ${new Date().toISOString()}`,
      "",
      `Open TAThouse: ${appUrl}`,
    ].filter((line): line is string => line !== null);

    await sendRawGmailMessage({
      accessToken: auth.accessToken,
      recipients,
      subject: `[TAThouse Alert] ${input.title}`,
      body: lines.join("\r\n"),
    });
  } catch (err) {
    console.error("Failed to record activity notification:", err);
  }
}
