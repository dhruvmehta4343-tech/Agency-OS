import { BrandChatPanel } from "@/components/brand-chat-panel";
import { requireClientPortalAccess } from "@/lib/auth";

export const dynamic = "force-dynamic";

interface ClientAssistantPageProps {
  params: Promise<{ brandSlug: string }>;
}

export default async function ClientAssistantPage({
  params,
}: ClientAssistantPageProps) {
  const { brandSlug } = await params;
  const { brand } = await requireClientPortalAccess(brandSlug);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          {brand.name} — Brand Assistant
        </h1>
        <p className="text-sm text-slate-600">
          Ask read-only questions about scripts waiting for review, production
          milestones, and client-visible performance reports.
        </p>
      </div>

      <BrandChatPanel
        mode="client"
        brand={{ id: brand.id, slug: brand.slug, name: brand.name }}
      />
    </div>
  );
}
