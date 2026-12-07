import { BrandChatPanel } from "@/components/brand-chat-panel";
import { requireAgencyAccess } from "@/lib/auth";
import { parseBrandAISettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

interface InternalAssistantPageProps {
  params: Promise<{ brandSlug: string }>;
}

export default async function InternalAssistantPage({
  params,
}: InternalAssistantPageProps) {
  const { brandSlug } = await params;
  const { brand } = await requireAgencyAccess(brandSlug);
  const aiEnabled = parseBrandAISettings(brand.settings).ai_enabled;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          {brand.name} — Agency AI Co-Pilot
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Search brand guidelines, query pipeline schedules and reports, or add
          compliant content drafts directly to Supabase.
        </p>
      </div>

      {aiEnabled ? (
        <BrandChatPanel
          mode="internal"
          brand={{ id: brand.id, slug: brand.slug, name: brand.name }}
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-sm text-slate-600 dark:text-slate-400">
          AI features are currently disabled for <strong>{brand.name}</strong> by an Admin in Settings.
        </div>
      )}
    </div>
  );
}
