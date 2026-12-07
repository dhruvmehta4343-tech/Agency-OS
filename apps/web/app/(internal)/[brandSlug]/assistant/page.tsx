import { BrandChatPanel } from "@/components/brand-chat-panel";
import { requireAgencyAccess } from "@/lib/auth";

export const dynamic = "force-dynamic";

interface InternalAssistantPageProps {
  params: Promise<{ brandSlug: string }>;
}

export default async function InternalAssistantPage({
  params,
}: InternalAssistantPageProps) {
  const { brandSlug } = await params;
  const { brand } = await requireAgencyAccess(brandSlug);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          {brand.name} — Agency AI Co-Pilot
        </h1>
        <p className="text-sm text-slate-600">
          Search brand guidelines, query pipeline schedules and reports, or add
          compliant content drafts directly to Supabase.
        </p>
      </div>

      <BrandChatPanel
        mode="internal"
        brand={{ id: brand.id, slug: brand.slug, name: brand.name }}
      />
    </div>
  );
}
