import type { ReactNode } from "react";
import { PortalChatDrawer } from "@/components/portal-chat-drawer";
import { PortalNav } from "@/components/portal-nav";
import { TAThouseLogo } from "@/components/tathouse-logo";
import { requireClientPortalAccess } from "@/lib/auth";
import { parseBrandAISettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface PortalLayoutProps {
  children: ReactNode;
  params: Promise<{ brandSlug: string }>;
}

export default async function ClientPortalLayout({
  children,
  params,
}: PortalLayoutProps) {
  const { brandSlug } = await params;
  const { context, brand, isAgencyPreview } =
    await requireClientPortalAccess(brandSlug);
  const aiEnabled = parseBrandAISettings(brand.settings).ai_enabled;

  const supabase = await createClient();
  const { count: pendingReviewCount } = await supabase
    .from("content_items")
    .select("id", { count: "exact", head: true })
    .eq("brand_id", brand.id)
    .eq("status", "client_review");

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PortalNav
        brand={brand}
        userEmail={context.email}
        isAgencyPreview={isAgencyPreview}
        pendingReviewCount={pendingReviewCount ?? 0}
      />
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 py-6">
        {children}
      </main>
      <footer className="border-t border-border-subtle py-4 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl flex items-center justify-center sm:justify-start gap-2 text-xs text-ink-muted">
          <span>Powered by</span>
          <TAThouseLogo variant="adaptive" size="xs" />
          <span className="font-semibold text-foreground">
            TAThouse
          </span>
        </div>
      </footer>
      {aiEnabled && (
        <PortalChatDrawer
          mode="client"
          brand={{ id: brand.id, slug: brand.slug, name: brand.name }}
        />
      )}
    </div>
  );
}
