"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Archive,
  ArrowLeft,
  Bot,
  CalendarDays,
  CheckSquare,
  FileBarChart2,
  Globe,
  Loader2,
  LogIn,
  LogOut,
  MoreHorizontal,
  Settings,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { parseBrandAISettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/client";
import { SlideOverDrawer } from "@/components/ui";
import type { Brand } from "@/types/database";

interface PortalNavProps {
  brand: Brand;
  userEmail: string;
  isAgencyPreview: boolean;
  pendingReviewCount?: number;
}

export function PortalNav({
  brand,
  userEmail,
  isAgencyPreview,
  pendingReviewCount = 0,
}: PortalNavProps) {
  const pathname = usePathname();
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  const isDefaultBetaClient = userEmail === "founder@betternutrition.in";
  const aiEnabled = parseBrandAISettings(brand.settings).ai_enabled;

  const navItems = [
    {
      href: `/portal/${brand.slug}/scripts`,
      label: "Scripts",
      icon: CheckSquare,
      badge: pendingReviewCount > 0 ? pendingReviewCount : undefined,
    },
    {
      href: `/portal/${brand.slug}/tracker`,
      label: "Progress",
      icon: Activity,
    },
    {
      href: `/portal/${brand.slug}/calendar`,
      label: "Calendar",
      icon: CalendarDays,
    },
    {
      href: `/portal/${brand.slug}/library`,
      label: "Library",
      icon: Archive,
    },
    {
      href: `/portal/${brand.slug}/reports`,
      label: "Reports",
      icon: FileBarChart2,
    },
    ...(aiEnabled
      ? [
          {
            href: `/portal/${brand.slug}/assistant`,
            label: "Assistant",
            icon: Bot,
          },
        ]
      : []),
    {
      href: `/portal/${brand.slug}/settings`,
      label: "Settings",
      icon: Settings,
    },
  ];

  async function handleCornerGoogleSignIn() {
    setGoogleError(null);
    setIsGoogleLoading(true);
    try {
      const supabase = createClient();
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      callbackUrl.searchParams.set("next", `/portal/${brand.slug}/scripts`);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: callbackUrl.toString() },
      });
      if (error) {
        setGoogleError(error.message);
        setIsGoogleLoading(false);
      }
    } catch {
      setGoogleError("Google sign-in unavailable.");
      setIsGoogleLoading(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-stage-border-brand-subtle dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur">
      {isAgencyPreview && (
        <div className="bg-slate-900 text-slate-100 text-xs px-4 py-1.5 flex items-center justify-center gap-3">
          <span>
            Agency Preview Mode - Viewing <strong>{brand.name}</strong> Client
            Portal
          </span>
          <Link
            href={`/${brand.slug}/tracker`}
            prefetch={false}
            className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 font-medium underline"
          >
            <ArrowLeft className="h-3 w-3" />
            Back to Internal TAThouse Portal
          </Link>
        </div>
      )}

      {googleError && (
        <div className="bg-stage-surface-warning border-b border-stage-border-warning px-4 py-1.5 text-center text-xs text-stage-ink-warning">
          Google Sign-In note: {googleError}
        </div>
      )}

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/*
          Same one-line contract as the internal header: the brand block gives
          width first, the nav compacts at lg and only relaxes at xl, and the
          account/sign-in actions sit behind "More" below xl.
        */}
        <div className="flex h-16 min-w-0 items-center justify-between gap-2 lg:gap-3 xl:gap-4">
          <Link
            href={`/portal/${brand.slug}/scripts`}
            prefetch={false}
            className="flex items-center gap-2.5 shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stage-focus-brand"
          >
            {brand.logo_url ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={brand.logo_url}
                alt={brand.name}
                className="h-9 w-9 rounded-xl object-cover border border-slate-200 dark:border-slate-700 bg-white shrink-0"
              />
            ) : (
              <div className="h-9 w-9 rounded-xl bg-stage-surface-brand text-stage-badge-ink flex items-center justify-center font-bold text-sm shadow-sm shrink-0">
                {brand.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 block leading-none whitespace-nowrap">
                {brand.name}
              </span>
              <span className="text-[11px] text-stage-ink-brand font-medium inline-flex items-center gap-1 mt-0.5 whitespace-nowrap">
                <ShieldCheck className="h-3 w-3 shrink-0" />
                <span className="hidden sm:inline">TAThouse Portal</span>
              </span>
            </div>
          </Link>

          {/*
            Desktop nav row: children are shrink-0 / nowrap, so when the header
            gets tight (lg–xl) the box can be allocated less space and the row
            scrolls internally instead of clipping over the account cluster.
          */}
          {/*
            prefetch={false}: every portal page is force-dynamic and its render is
            ~7 sequential Supabase round-trips (~2-5s). The default prefetch fires a
            full render per link the moment the header mounts, so loading one page
            silently costs six more renders that compete with the page being read.
          */}
          <nav className="hidden lg:flex items-center gap-0.5 xl:gap-1 min-w-0 overflow-x-auto no-scrollbar">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  className={`inline-flex items-center gap-1.5 xl:gap-2 rounded-lg px-2 xl:px-2.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stage-focus-brand ${
                    isActive
                      ? "bg-stage-surface-success text-stage-ink-success"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span className="ml-0.5 inline-flex items-center justify-center rounded-full bg-stage-solid-info px-1.5 py-0.5 text-[10px] font-bold text-stage-badge-ink leading-none">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/*
            max-w-7xl caps this row at 1216px for every viewport from 1280 up, so
            a 1280px MacBook Air and a 27" display get the SAME budget. The row
            therefore carries one fixed set of controls: the 7-link nav needs
            636px, so the cluster stays compact and the verbose forms (email,
            "Sign in with Google", "Login as Internal User") live in the Account
            drawer instead of competing for header width and clipping the nav.
            Google + internal login shed out below xl, where the nav needs the
            room; "More" is always the way back to them.
          */}
          <div className="flex items-center gap-1.5 sm:gap-2 xl:gap-2.5 shrink-0">
            {!isAgencyPreview && isDefaultBetaClient && (
              <button
                type="button"
                disabled={isGoogleLoading}
                onClick={handleCornerGoogleSignIn}
                title="Optional: Sign in with your Google account"
                aria-label="Sign in with Google"
                className="hidden xl:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition active:scale-[0.99] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stage-focus-brand"
              >
                {isGoogleLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                ) : (
                  <Globe className="h-3.5 w-3.5 text-stage-ink-brand" />
                )}
                {/* Icon-only in the header: this row has one fixed budget at every
                    width >= 1280, and the drawer carries the labelled version. */}
              </button>
            )}

            {!isAgencyPreview && (
              <Link
                href={`/login?mode=internal&next=${encodeURIComponent(`/${brand.slug}/tracker`)}`}
                prefetch={false}
                className="inline-flex items-center gap-1.5 rounded-lg bg-stage-solid-brand px-2.5 py-1.5 text-xs font-semibold text-stage-badge-ink hover:bg-stage-solid-brand-strong shadow-xs transition active:scale-[0.99] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stage-focus-brand focus-visible:ring-offset-2"
              >
                <LogIn className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden 2xl:inline">Login as Internal User</span>
                <span className="2xl:hidden">Internal</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-label="Account and sign-in options"
              title="Account and sign-in options"
              className="inline-flex items-center rounded-lg border border-slate-200 px-2 py-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stage-focus-brand"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>

            <form action="/auth/signout" method="post" className="shrink-0">
              <button
                type="submit"
                title="Sign out"
                aria-label="Sign out"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition active:scale-[0.99] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stage-focus-danger"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden xl:inline">Sign out</span>
              </button>
            </form>
          </div>
        </div>

        <nav className="flex lg:hidden items-center gap-1 pb-2 overflow-x-auto no-scrollbar">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition active:scale-[0.99] ${
                  isActive
                    ? "bg-stage-surface-success text-stage-ink-success"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className="inline-flex items-center justify-center rounded-full bg-stage-solid-info px-1.5 py-0.5 text-[10px] font-bold text-stage-badge-ink leading-none">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      <SlideOverDrawer
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        side="right"
        size="sm"
        title="Account"
        description="Sign-in options and shortcuts hidden from the header at this width."
      >
        <div className="space-y-5 p-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center gap-2">
              <UserRound className="h-4 w-4 shrink-0 text-slate-400" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900">
                {userEmail}
              </span>
            </div>
            <span className="mt-1 inline-block text-[11px] font-semibold text-stage-ink-brand">
              Client · {brand.name}
            </span>
          </div>

          {!isAgencyPreview && isDefaultBetaClient && (
            <div>
              <p className="text-[11px] font-semibold text-slate-500 mb-2">
                Google
              </p>
              <button
                type="button"
                disabled={isGoogleLoading}
                onClick={() => {
                  setMoreOpen(false);
                  void handleCornerGoogleSignIn();
                }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stage-focus-brand"
              >
                {isGoogleLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                ) : (
                  <Globe className="h-3.5 w-3.5 text-stage-ink-brand" />
                )}
                Sign in with Google
              </button>
            </div>
          )}

          {!isAgencyPreview && (
            <div>
              <p className="text-[11px] font-semibold text-slate-500 mb-2">
                TAThouse team
              </p>
              <Link
                href={`/login?mode=internal&next=${encodeURIComponent(`/${brand.slug}/tracker`)}`}
                prefetch={false}
                onClick={() => setMoreOpen(false)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 shadow-xs transition active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stage-focus-brand focus-visible:ring-offset-2"
              >
                <LogIn className="h-4 w-4 shrink-0" />
                Login as Internal User
              </Link>
            </div>
          )}

          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stage-focus-danger"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              Sign out
            </button>
          </form>
        </div>
      </SlideOverDrawer>
    </header>
  );
}
