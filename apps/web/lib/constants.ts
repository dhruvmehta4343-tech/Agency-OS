import type { ContentStatus, ReportType } from "@/types/database";

export interface StageMeta {
  value: ContentStatus;
  label: string;
  description: string;
  badgeClass: string;
  dotClass: string;
}

export const PIPELINE_STAGES: StageMeta[] = [
  {
    value: "idea",
    label: "Idea",
    description: "Internal brainstorming & research concepts",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    dotClass: "bg-slate-400",
  },
  {
    value: "drafting",
    label: "Drafting",
    description: "Scriptwriting & Hinglish caption drafting",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
  },
  {
    value: "client_review",
    label: "Client Review",
    description: "Awaiting brand sign-off or revision notes",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
    dotClass: "bg-indigo-500",
  },
  {
    value: "approved",
    label: "Approved",
    description: "Signed off by client, queued for production",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    dotClass: "bg-emerald-500",
  },
  {
    value: "shooting",
    label: "Shooting",
    description: "In production / studio or kitchen filming",
    badgeClass: "bg-orange-50 text-orange-800 border-orange-200",
    dotClass: "bg-orange-500",
  },
  {
    value: "editing",
    label: "Editing",
    description: "Post-production, cutdowns & kinetic subtitles",
    badgeClass: "bg-purple-50 text-purple-800 border-purple-200",
    dotClass: "bg-purple-500",
  },
  {
    value: "scheduled",
    label: "Scheduled",
    description: "Queued for publishing on target date",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
    dotClass: "bg-sky-500",
  },
  {
    value: "published",
    label: "Published",
    description: "Live across channels",
    badgeClass: "bg-green-50 text-green-800 border-green-200",
    dotClass: "bg-green-600",
  },
];

export const CLIENT_VISIBLE_STAGES: StageMeta[] = PIPELINE_STAGES.filter(
  (stage) => stage.value !== "idea",
);

export const STAGE_MAP: Record<ContentStatus, StageMeta> = PIPELINE_STAGES.reduce(
  (acc, stage) => {
    acc[stage.value] = stage;
    return acc;
  },
  {} as Record<ContentStatus, StageMeta>,
);

export const PLATFORM_OPTIONS = [
  { value: "instagram_reel", label: "Instagram Reel" },
  { value: "instagram_carousel", label: "Instagram Carousel" },
  { value: "youtube_short", label: "YouTube Short" },
  { value: "linkedin_post", label: "LinkedIn Post" },
];

export const CONTENT_TYPE_OPTIONS = [
  { value: "short_video", label: "Short Video" },
  { value: "carousel", label: "Carousel" },
  { value: "static_post", label: "Static Post" },
  { value: "story", label: "Story" },
];

export const REPORT_TYPE_LABELS: Record<ReportType, string> = {
  weekly_research: "Weekly AI Research",
  weekly_analytics: "Weekly Performance Analytics",
  campaign: "Campaign Report",
  audit: "Brand Audit",
};

export function getPlatformLabel(platform: string): string {
  return (
    PLATFORM_OPTIONS.find((item) => item.value === platform)?.label ??
    platform.replace(/_/g, " ")
  );
}
