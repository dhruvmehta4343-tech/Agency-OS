export type UserRole = "agency_admin" | "agency_member" | "client";

export type BrandDocType =
  | "positioning"
  | "products"
  | "skill"
  | "guideline"
  | "other";

export type ContentStatus =
  | "idea"
  | "drafting"
  | "client_review"
  | "approved"
  | "shooting"
  | "editing"
  | "scheduled"
  | "published";

export type ReportType =
  | "weekly_research"
  | "weekly_analytics"
  | "campaign"
  | "audit";

export type ChatPortal = "internal" | "client";
export type ChatRole = "user" | "assistant" | "system" | "tool";

export type ThemeMode = "light" | "dark" | "system";
export type AICadence = "weekly" | "biweekly" | "monthly";
export type ReportTone = "executive_concise" | "detailed_analyst" | "action_first";
export type DeliveryDay =
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday"
  | "sunday";

export interface UserPreferences {
  theme: ThemeMode;
  default_landing: "resume_last" | "home";
  compact_density: boolean;
  email_login_alerts: boolean;
}

export interface BrandAISettings {
  ai_enabled: boolean;
  client_auto_generate_enabled: boolean;
  research_cadence: AICadence;
  analytics_cadence: AICadence;
  delivery_day: DeliveryDay;
  report_tone: ReportTone;
  auto_publish_to_portal: boolean;
  enforce_compliance_gate: boolean;
}

export interface BrandSettings {
  brand_accent?: string;
  default_platform?: string;
  ai?: Partial<BrandAISettings>;
  [key: string]: unknown;
}

export interface Brand {
  id: string;
  slug: string;
  name: string;
  industry: string | null;
  website_url: string | null;
  logo_url: string | null;
  link_access_mode: "restricted" | "anyone_with_link";
  settings: BrandSettings;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  role: UserRole;
  brand_id: string | null;
  preferences?: Partial<UserPreferences>;
  created_at: string;
  updated_at: string;
}

export interface BrandDoc {
  id: string;
  brand_id: string;
  slug: string;
  title: string;
  doc_type: BrandDocType;
  content: string;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface ContentReference {
  id: string;
  type: "link" | "image" | "ai_visual";
  title: string;
  url: string;
  prompt?: string;
  created_at: string;
}

export type IntegrationProvider = "google_workspace" | "meta";
export type IntegrationStatus = "disconnected" | "connected" | "error";

export interface ContentMetadata {
  references?: ContentReference[];
  raw_data_url?: string | null;
  edited_draft_url?: string | null;
  drive_folder_url?: string | null;
  google_calendar_event_id?: string | null;
  pillar?: string | null;
  is_winner?: boolean;
  performance_note?: string | null;
  [key: string]: unknown;
}

export interface BrandIntegration {
  id: string;
  brand_id: string;
  provider: IntegrationProvider;
  status: IntegrationStatus;
  config: Record<string, unknown>;
  tokens: Record<string, unknown>;
  last_synced_at: string | null;
  last_error: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export function getContentMetadata(
  metadata: Record<string, unknown> | null | undefined,
): ContentMetadata {
  if (!metadata || typeof metadata !== "object") {
    return {};
  }
  const rawRefs = Array.isArray((metadata as Record<string, unknown>).references)
    ? ((metadata as Record<string, unknown>).references as unknown[])
    : [];

  const references: ContentReference[] = rawRefs.filter(
    (entry): entry is ContentReference =>
      Boolean(
        entry &&
          typeof entry === "object" &&
          typeof (entry as ContentReference).url === "string" &&
          typeof (entry as ContentReference).title === "string",
      ),
  );

  const rawDataUrl =
    typeof (metadata as Record<string, unknown>).raw_data_url === "string"
      ? ((metadata as Record<string, unknown>).raw_data_url as string)
      : null;
  const editedDraftUrl =
    typeof (metadata as Record<string, unknown>).edited_draft_url === "string"
      ? ((metadata as Record<string, unknown>).edited_draft_url as string)
      : null;
  const driveFolderUrl =
    typeof (metadata as Record<string, unknown>).drive_folder_url === "string"
      ? ((metadata as Record<string, unknown>).drive_folder_url as string)
      : null;
  const googleCalendarEventId =
    typeof (metadata as Record<string, unknown>).google_calendar_event_id ===
    "string"
      ? ((metadata as Record<string, unknown>).google_calendar_event_id as string)
      : null;
  const pillar =
    typeof (metadata as Record<string, unknown>).pillar === "string"
      ? ((metadata as Record<string, unknown>).pillar as string)
      : null;
  const isWinner =
    Boolean((metadata as Record<string, unknown>).is_winner);
  const performanceNote =
    typeof (metadata as Record<string, unknown>).performance_note === "string"
      ? ((metadata as Record<string, unknown>).performance_note as string)
      : null;

  return {
    ...(metadata as Record<string, unknown>),
    references,
    raw_data_url: rawDataUrl,
    edited_draft_url: editedDraftUrl,
    drive_folder_url: driveFolderUrl,
    google_calendar_event_id: googleCalendarEventId,
    pillar,
    is_winner: isWinner,
    performance_note: performanceNote,
  };
}

export interface ContentItem {
  id: string;
  brand_id: string;
  title: string;
  platform: string;
  content_type: string;
  status: ContentStatus;
  hook: string | null;
  script_body: string | null;
  caption: string | null;
  visual_notes: string | null;
  scheduled_date: string | null;
  published_url: string | null;
  client_feedback: string | null;
  feedback_requested_at: string | null;
  approved_at: string | null;
  approved_by: string | null;
  created_by: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface Report {
  id: string;
  brand_id: string;
  report_type: ReportType;
  title: string;
  period_start: string | null;
  period_end: string | null;
  summary: string | null;
  content_markdown: string;
  metrics: Record<string, unknown>;
  is_client_visible: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  brand_id: string;
  user_id: string | null;
  portal: ChatPortal;
  role: ChatRole;
  content: string;
  tool_calls: unknown[] | null;
  created_at: string;
}

export interface ActivityNotification {
  id: string;
  brand_id: string | null;
  actor_id: string | null;
  actor_email: string | null;
  event_type: string;
  title: string;
  description: string | null;
  metadata: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

export interface PlatformSettings {
  id: string;
  allow_internal_brand_creation: boolean;
  default_ai_cadence: AICadence;
  default_theme: ThemeMode;
  default_gemini_model: string | null;
  global_notification_emails: string[];
  updated_by: string | null;
  updated_at: string;
}

export interface BrandInvite {
  id: string;
  brand_id: string;
  email: string;
  assigned_role: UserRole;
  token: string;
  invited_by: string | null;
  accepted_at: string | null;
  created_at: string;
}
