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
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
          {brand.name} - Brand Assistant
        </h1>
        <p className="text-sm text-ink-muted">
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
        <div className="rounded-2xl border border-border-subtle bg-card p-6 text-sm text-ink-muted">
          The Brand AI Assistant is currently turned off for this workspace.
        </div>
      )}
    </div>
  );
}
