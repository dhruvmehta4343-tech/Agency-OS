import { redirect } from "next/navigation";
import { getSessionContext, isAgencyRole } from "@/lib/auth";
import { getDefaultBrandSlug } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

export default async function RootPage() {
  const defaultSlug = getDefaultBrandSlug();
  const context = await getSessionContext();

  if (context?.profile && isAgencyRole(context.profile.role)) {
    const slug = context.homeBrand?.slug ?? defaultSlug;
    redirect(`/${slug}/tracker`);
  }

  if (context?.profile?.role === "client" && context.homeBrand?.slug) {
    redirect(`/portal/${context.homeBrand.slug}/scripts`);
  }

  // Reroute directly to the Client Portal dashboard for effortless client entry.
  redirect(`/portal/${defaultSlug}/scripts`);
}
