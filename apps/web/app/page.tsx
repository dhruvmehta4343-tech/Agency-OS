import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionContext, isAgencyRole } from "@/lib/auth";
import { getAllBrandsCached } from "@/lib/settings";
import { getDefaultBrandSlug } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

export default async function RootPage() {
  const defaultSlug = getDefaultBrandSlug();
  const context = await getSessionContext();

  if (context?.profile && isAgencyRole(context.profile.role)) {
    const cookieStore = await cookies();
    const lastBrandSlug = cookieStore.get("tathouse_last_brand")?.value?.trim();

    if (lastBrandSlug) {
      const brands = await getAllBrandsCached();
      if (brands.some((b) => b.slug === lastBrandSlug)) {
        redirect(`/${lastBrandSlug}/tracker`);
      }
    }
    redirect("/home");
  }

  if (context?.profile?.role === "client" && context.homeBrand?.slug) {
    redirect(`/portal/${context.homeBrand.slug}/scripts`);
  }

  // Default entry for unauthenticated visitors goes cleanly to default client portal or login
  redirect(`/portal/${defaultSlug}/scripts`);
}
