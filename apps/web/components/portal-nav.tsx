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
  Settings,
  ShieldCheck,
} from "lucide-react";
import { parseBrandAISettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/client";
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
    <header className="sticky top-0 z-30 border-b border-emerald-900/10 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur">
      {isAgencyPreview && (
        <div className="bg-slate-900 text-slate-100 text-xs px-4 py-1.5 flex items-center justify-center gap-3">
          <span>
            Agency Preview Mode — Viewing <strong>{brand.name}</strong> Client
            Portal
          </span>
          <Link
            href={`/${brand.slug}/tracker`}
            className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 font-medium underline"
          >
            <ArrowLeft className="h-3 w-3" />
            Back to Internal TAThouse Portal
          </Link>
        </div>
      )}

      {googleError && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-1.5 text-center text-xs text-amber-900">
          Google Sign-In note: {googleError}
        </div>
      )}

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-3">
          <Link
            href={`/portal/${brand.slug}/scripts`}
            className="flex items-center gap-2.5 shrink-0"
          >
            {brand.logo_url ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={brand.logo_url}
                alt={brand.name}
                className="h-9 w-9 rounded-xl object-cover border border-slate-200 dark:border-slate-700 bg-white shrink-0"
              />
            ) : (
              <div className="h-9 w-9 rounded-xl bg-emerald-700 text-white flex items-center justify-center font-bold text-sm shadow-sm shrink-0">
                {brand.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 block leading-none whitespace-nowrap">
                {brand.name}
              </span>
              <span className="text-[11px] text-emerald-700 font-medium inline-flex items-center gap-1 mt-0.5 whitespace-nowrap">
                <ShieldCheck className="h-3 w-3 shrink-0" />
                TAThouse Portal
              </span>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-1 min-w-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs xl:text-sm font-medium whitespace-nowrap shrink-0 transition ${
                    isActive
                      ? "bg-emerald-50 text-emerald-800"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span className="ml-0.5 inline-flex items-center justify-center rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {!isDefaultBetaClient && (
              <span className="hidden xl:inline text-xs text-slate-500 max-w-[150px] truncate">
                {userEmail}
              </span>
            )}

            {!isAgencyPreview && isDefaultBetaClient && (
              <button
                type="button"
                disabled={isGoogleLoading}
                onClick={handleCornerGoogleSignIn}
                title="Optional: Sign in with your Google account"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition whitespace-nowrap"
              >
                {isGoogleLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Globe className="h-3.5 w-3.5 text-emerald-700" />
                )}
                <span className="hidden sm:inline">Sign in with Google</span>
                <span className="sm:hidden">Google</span>
              </button>
            )}

            {!isAgencyPreview && (
              <Link
                href={`/login?mode=internal&next=${encodeURIComponent(`/${brand.slug}/tracker`)}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-emerald-500 shadow-xs transition whitespace-nowrap"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Login as Internal User</span>
                <span className="sm:hidden">Internal</span>
              </Link>
            )}

            <form action="/auth/signout" method="post">
              <button
                type="submit"
                title="Sign out"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition"
              >
                <LogOut className="h-3.5 w-3.5" />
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
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition ${
                  isActive
                    ? "bg-emerald-50 text-emerald-800"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className="inline-flex items-center justify-center rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
