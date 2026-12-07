import { SettingsHub } from "@/components/settings-hub";
import { requireClientPortalAccess } from "@/lib/auth";

export const dynamic = "force-dynamic";

interface ClientSettingsPageProps {
  params: Promise<{ brandSlug: string }>;
}

export default async function ClientPortalSettingsPage({
  params,
}: ClientSettingsPageProps) {
  const { brandSlug } = await params;
  const { context, brand } = await requireClientPortalAccess(brandSlug);

  return (
    <SettingsHub
      mode="client_portal"
      userRole={context.profile!.role}
      userEmail={context.email}
      initialPreferences={context.profile?.preferences}
      brand={brand}
    />
  );
}
