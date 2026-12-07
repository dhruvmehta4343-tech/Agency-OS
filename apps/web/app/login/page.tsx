import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AlertTriangle, ArrowLeft, Layers3, ShieldCheck } from "lucide-react";
import {
  getSessionContext,
  isAgencyRole,
  resolveDefaultLandingPath,
} from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDefaultBrandSlug, getSupabaseEnv } from "@/lib/supabase/env";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

interface LoginPageProps {
  searchParams: Promise<{
    error?: string;
    next?: string;
    mode?: string;
    brand?: string;
  }>;
}

const ERROR_MESSAGES: Record<string, string> = {
  missing_profile:
    "Your account signed in, but no matching row exists in public.profiles. Ask an agency admin to invite your email.",
  missing_brand:
    "Your client profile is missing a valid brand assignment in public.profiles.",
  brand_not_found:
    "No active brands were found in public.brands. Ask an internal admin to create a brand first.",
  access_restricted:
    "This workspace is restricted. Please sign in with an invited Gmail address or ask the brand team to share access with you.",
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { error, next, mode, brand: brandSlugParam } = await searchParams;
  const { isConfigured } = getSupabaseEnv();
  const isInternalMode = mode === "internal";
  const defaultSlug = getDefaultBrandSlug();

  let targetBrand: { name: string; slug: string; logo_url: string | null } | null =
    null;
  if (brandSlugParam?.trim()) {
    const admin = createAdminClient();
    if (admin) {
      const { data } = await admin
        .from("brands")
        .select("name, slug, logo_url")
        .eq("slug", brandSlugParam.trim())
        .maybeSingle<{ name: string; slug: string; logo_url: string | null }>();
      targetBrand = data ?? null;
    }
  }

  if (isConfigured && !error) {
    const context = await getSessionContext();
    if (
      context?.profile &&
      (!isInternalMode || isAgencyRole(context.profile.role))
    ) {
      const cookieStore = await cookies();
      const lastBrandSlug = cookieStore.get("tathouse_last_brand")?.value;
      const target = await resolveDefaultLandingPath(context, {
        lastBrandSlug,
      });
      redirect(target);
    }
  }

  const errorMessage = error ? ERROR_MESSAGES[error] ?? error : null;

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/90 p-6 sm:p-8 shadow-2xl text-slate-100">
        <div className="flex items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-3">
            {targetBrand?.logo_url ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={targetBrand.logo_url}
                alt={targetBrand.name}
                className="h-11 w-11 rounded-xl object-cover border border-slate-700 bg-white shrink-0"
              />
            ) : (
              <div className="h-11 w-11 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-400 shrink-0">
                <Layers3 className="h-6 w-6" />
              </div>
            )}
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-white">
                {targetBrand ? targetBrand.name : "TAThouse"}
              </h1>
              <p className="text-xs text-slate-400">
                {targetBrand
                  ? "Shared Brand Workspace Sign-In"
                  : isInternalMode
                    ? "Internal Team Workspace Sign-In"
                    : "Multi-Tenant Creative & Brand Operations"}
              </p>
            </div>
          </div>

          <Link
            href={`/portal/${defaultSlug}/scripts`}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Client Portal
          </Link>
        </div>

        {!isConfigured && (
          <div className="mb-5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200 flex gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
            <div>
              <p className="font-medium text-amber-100">
                Supabase environment not configured
              </p>
              <p className="mt-1 text-amber-200/80">
                Add <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code>{" "}
                and{" "}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{" "}
                to <code className="font-mono">apps/web/.env.local</code> before
                signing in.
              </p>
            </div>
          </div>
        )}

        {errorMessage && (
          <div className="mb-5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-200 space-y-2">
            <p>{errorMessage}</p>
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="inline-flex items-center rounded-md bg-rose-500/20 px-2.5 py-1 text-xs font-medium text-rose-100 hover:bg-rose-500/30 transition"
              >
                Sign out and switch account
              </button>
            </form>
          </div>
        )}

        <LoginForm
          isConfigured={isConfigured}
          nextPath={next}
          isInternalMode={isInternalMode}
          brandSlug={targetBrand?.slug ?? brandSlugParam}
        />

        <div className="mt-6 pt-5 border-t border-slate-800 flex items-start gap-2.5 text-xs text-slate-400">
          <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
          <p>
            Authorized team members and brand partners are routed automatically
            to their scoped TAThouse workspace.
          </p>
        </div>
      </div>
    </main>
  );
}
