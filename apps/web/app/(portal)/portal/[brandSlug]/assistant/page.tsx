import { BrandChatPanel } from "@/components/brand-chat-panel";
import { requireClientPortalAccess } from "@/lib/auth";
import { parseBrandAISettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

interface ClientAssistantPageProps {
  params: Promise<{ brandSlug: string }>;
}

export default async function ClientAssistantPage({
  params,
}: ClientAssistantPageProps) {
  const { brandSlug } = await params;
  const { brand } = await requireClientPortalAccess(brandSlug);
  const aiEnabled = parseBrandAISettings(brand.settings).ai_enabled;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          {brand.name} — Brand Assistant
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Ask read-only questions about scripts waiting for review, production
          milestones, and client-visible performance reports.
        </p>
      </div>

      {aiEnabled ? (
        <BrandChatPanel
          mode="client"
          brand={{ id: brand.id, slug: brand.slug, name: brand.name }}
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-sm text-slate-600 dark:text-slate-400">
          The Brand AI Assistant is currently turned off for this workspace.
        </div>
      )}
    </div>
  );
}
