"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Archive,
  Bot,
  CalendarDays,
  ExternalLink,
  FileBarChart2,
  KanbanSquare,
  Layers3,
  LogOut,
  Settings,
  Share2,
} from "lucide-react";
import { NotificationsBell } from "@/components/notifications-bell";
import { ShareBrandModal } from "@/components/share-brand-modal";
import { parseBrandAISettings } from "@/lib/settings";
import type { Brand, UserRole } from "@/types/database";

interface InternalNavProps {
  activeBrand: Brand;
  allBrands: Brand[];
  userEmail: string;
  userRole: UserRole;
}

export function InternalNav({
  activeBrand,
  allBrands,
  userEmail,
  userRole,
}: InternalNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [shareOpen, setShareOpen] = useState(false);
  const aiEnabled = parseBrandAISettings(activeBrand.settings).ai_enabled;

  const navItems = [
    {
      href: `/${activeBrand.slug}/tracker`,
      label: "Tracker",
      icon: KanbanSquare,
    },
    {
      href: `/${activeBrand.slug}/calendar`,
      label: "Calendar",
      icon: CalendarDays,
    },
    {
      href: `/${activeBrand.slug}/library`,
      label: "Library",
      icon: Archive,
    },
    {
      href: `/${activeBrand.slug}/reports`,
      label: "Reports",
      icon: FileBarChart2,
    },
    ...(aiEnabled
      ? [
          {
            href: `/${activeBrand.slug}/assistant`,
            label: "AI Co-Pilot",
            icon: Bot,
          },
        ]
      : []),
    {
      href: `/${activeBrand.slug}/settings`,
      label: "Settings",
      icon: Settings,
    },
  ];

  function handleBrandSwitch(nextSlug: string) {
    const suffix = pathname.split("/").slice(2).join("/") || "tracker";
    router.push(`/${nextSlug}/${suffix}`);
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between gap-4">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <Link
                href="/home"
                title="All Brands Home"
                className="flex items-center gap-2.5 text-slate-900 dark:text-slate-100 shrink-0"
              >
                <div className="h-9 w-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-sm">
                  <Layers3 className="h-5 w-5" />
                </div>
                <div className="hidden sm:block">
                  <span className="text-sm font-semibold tracking-tight block leading-none">
                    TAThouse
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    All Brands Home
                  </span>
                </div>
              </Link>

              <div className="h-6 w-px bg-slate-200 dark:bg-slate-700 hidden sm:block" />

              <div className="flex items-center gap-2 min-w-0">
                {activeBrand.logo_url && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={activeBrand.logo_url}
                    alt={activeBrand.name}
                    className="hidden sm:block h-7 w-7 rounded-md object-cover border border-slate-200 dark:border-slate-700 bg-white shrink-0"
                  />
                )}
                <label htmlFor="brand-switcher" className="sr-only">
                  Active Brand
                </label>
                <select
                  id="brand-switcher"
                  value={activeBrand.slug}
                  onChange={(e) => handleBrandSwitch(e.target.value)}
                  className="max-w-[140px] sm:max-w-none truncate rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 focus:border-emerald-500 focus:outline-none"
                >
                  {allBrands.map((brand) => (
                    <option key={brand.id} value={brand.slug}>
                      {brand.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <nav className="hidden lg:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive =
                  pathname.startsWith(item.href) ||
                  (item.label === "Settings" &&
                    pathname.includes("/integrations"));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
                      isActive
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                title="Share Brand Link & Manage Access"
                className="inline-flex items-center gap-1.5 rounded-full bg-sky-600 px-3 sm:px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-sky-500 transition"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Share</span>
              </button>

              <NotificationsBell />

              <Link
                href={`/portal/${activeBrand.slug}/scripts`}
                className="hidden xl:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
              >
                Portal Preview
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>

              <div className="hidden xl:flex flex-col items-end">
                <span className="text-xs font-medium text-slate-800 dark:text-slate-200 max-w-[140px] truncate">
                  {userEmail}
                </span>
                <span className="text-[11px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400 font-semibold">
                  {userRole === "agency_admin" ? "Admin" : "Internal"}
                </span>
              </div>

              <form action="/auth/signout" method="post">
                <button
                  type="submit"
                  title="Sign out"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 transition"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign out</span>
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
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <ShareBrandModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        brand={activeBrand}
        callerRole={userRole}
      />
    </>
  );
}
