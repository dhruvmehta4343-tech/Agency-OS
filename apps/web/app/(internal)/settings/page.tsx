import { SettingsHub } from "@/components/settings-hub";
import { requireInternalSession } from "@/lib/auth";
import { getPlatformSettingsCached } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function GlobalInternalSettingsPage() {
  const [{ context, allBrands }, platformSettings] = await Promise.all([
    requireInternalSession(),
    getPlatformSettingsCached(),
  ]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8">
        <SettingsHub
          mode="global_internal"
          userRole={context.profile!.role}
          userEmail={context.email}
          initialPreferences={context.profile?.preferences}
          allBrands={allBrands}
          platformSettings={platformSettings}
        />
      </main>
    </div>
  );
}
