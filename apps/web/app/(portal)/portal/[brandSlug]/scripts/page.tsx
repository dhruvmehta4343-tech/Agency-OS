import { ClientScriptsReview } from "@/components/client-scripts-review";
import { requireClientPortalAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ContentItem } from "@/types/database";

export const dynamic = "force-dynamic";

interface ClientScriptsPageProps {
  params: Promise<{ brandSlug: string }>;
}

export default async function ClientScriptsPage({
  params,
}: ClientScriptsPageProps) {
  const { brandSlug } = await params;
  const { brand } = await requireClientPortalAccess(brandSlug);
  const supabase = await createClient();

  // Explicit brand_id isolation + never expose internal 'idea' items to clients.
  const { data: items } = await supabase
    .from("content_items")
    .select("*")
    .eq("brand_id", brand.id)
    .neq("status", "idea")
    .order("updated_at", { ascending: false })
    .returns<ContentItem[]>();

  return (
    <ClientScriptsReview
      brandSlug={brand.slug}
      brandName={brand.name}
      items={items ?? []}
    />
  );
}
