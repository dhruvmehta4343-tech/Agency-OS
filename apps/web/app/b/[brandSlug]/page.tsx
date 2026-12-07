import Link from "next/link";
import { redirect } from "next/navigation";
import { Lock, LogOut } from "lucide-react";
import { getSessionContext, isAgencyRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

interface BrandEntryPageProps {
  params: Promise<{ brandSlug: string }>;
  searchParams: Promise<{ access?: string }>;
}

export default async function BrandLinkEntryPage({
  params,
  searchParams,
}: BrandEntryPageProps) {
  const { brandSlug } = await params;
  const { access } = await searchParams;

  const admin = createAdminClient();
  const brandQuery = admin
    ? await admin
        .from("brands")
        .select("id, slug, name, logo_url, link_access_mode")
        .eq("slug", brandSlug)
        .maybeSingle<{
          id: string;
          slug: string;
          name: string;
          logo_url: string | null;
          link_access_mode: "restricted" | "anyone_with_link";
        }>()
    : { data: null };

  const brand = brandQuery.data;
  if (!brand) {
    return (
      <main className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-3 shadow-sm">
          <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            Brand Link Not Found
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            We couldn&apos;t find a TAThouse workspace matching{" "}
            <code className="font-mono">{brandSlug}</code>.
          </p>
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Go to Sign In
          </Link>
        </div>
      </main>
    );
  }

  const context = await getSessionContext();
  if (!context) {
    redirect(
      `/login?brand=${encodeURIComponent(brand.slug)}&next=${encodeURIComponent(`/b/${brand.slug}`)}`,
    );
  }

  if (context.profile && isAgencyRole(context.profile.role)) {
    redirect(`/${brand.slug}/tracker`);
  }

  if (
    context.profile?.role === "client" &&
    context.profile.brand_id === brand.id
  ) {
    redirect(`/portal/${brand.slug}/scripts`);
  }

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
      <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-lg space-y-5">
        <div className="flex items-center gap-3">
          {brand.logo_url ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={brand.logo_url}
              alt={brand.name}
              className="h-12 w-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
            />
          ) : (
            <div className="h-12 w-12 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-700 dark:text-amber-300">
              <Lock className="h-5 w-5" />
            </div>
          )}
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {access === "denied"
                ? `Access Required for ${brand.name}`
                : `${brand.name} is Restricted`}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Signed in as {context.email || "current user"}
            </p>
          </div>
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          Only Google accounts invited to <strong>{brand.name}</strong> can
          view this client workspace. Ask your TAThouse manager to add your
          Gmail via the top-right <strong>Share</strong> button, or switch to an
          invited account.
        </p>

        <div className="flex flex-wrap items-center gap-2 pt-2">
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition"
            >
              <LogOut className="h-3.5 w-3.5" />
              Switch Account
            </button>
          </form>

          {context.homeBrand?.slug && (
            <Link
              href={`/portal/${context.homeBrand.slug}/scripts`}
              className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              Open My Brand ({context.homeBrand.name})
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}
