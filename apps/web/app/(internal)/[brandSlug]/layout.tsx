import type { ReactNode } from "react";
import { requireAgencyAccess } from "@/lib/auth";
import { InternalNav } from "@/components/internal-nav";
import { PortalChatDrawer } from "@/components/portal-chat-drawer";
import { parseBrandAISettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

interface InternalBrandLayoutProps {
  children: ReactNode;
  params: Promise<{ brandSlug: string }>;
}

export default async function InternalBrandLayout({
  children,
  params,
}: InternalBrandLayoutProps) {
  const { brandSlug } = await params;
  const { context, brand, allBrands } = await requireAgencyAccess(brandSlug);
  const aiEnabled = parseBrandAISettings(brand.settings).ai_enabled;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <InternalNav
        activeBrand={brand}
        allBrands={allBrands}
        userEmail={context.email}
        userRole={context.profile!.role}
      />
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6">
        {children}
      </main>
      {aiEnabled && (
        <PortalChatDrawer
          mode="internal"
          brand={{ id: brand.id, slug: brand.slug, name: brand.name }}
        />
      )}
    </div>
  );
}
