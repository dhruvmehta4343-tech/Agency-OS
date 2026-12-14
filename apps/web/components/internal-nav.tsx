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
  LogOut,
  MoreHorizontal,
  Settings,
  Share2,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { NotificationsBell } from "@/components/notifications-bell";
import { ShareBrandModal } from "@/components/share-brand-modal";
import { TAThouseLogo } from "@/components/tathouse-logo";
import { SlideOverDrawer } from "@/components/ui";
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
  const [moreOpen, setMoreOpen] = useState(false);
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
          {/*
            One aligned line at every width. mx-auto max-w-7xl caps this bar's
            content box at 1216px for EVERY viewport from 1280 up - measured at
            1280, 1440, 1536, all 1216 - so a 13"/15" MacBook Air, a 1366 laptop
            and a 27" monitor share ONE budget. Wider screens do not buy room
            here, which is why nothing on this line steps up at xl or 2xl: the
            nav keeps one fixed sizing and the right cluster one fixed set
            (Share, bell, Account, Sign out). Space is released instead by the
            left half (flex-1 min-w-0 + overflow-hidden), which shortens the
            brand name before anything in the bar collides.
          */}
          <div className="flex h-16 min-w-0 items-center justify-between gap-2 lg:gap-3 xl:gap-4">
            <div className="flex items-center gap-2 sm:gap-3 xl:gap-4 min-w-0 flex-1">
              <Link
                href="/home"
                title="All Brands Home"
                className="flex items-center gap-2.5 text-slate-900 dark:text-slate-100 shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <TAThouseLogo variant="badge" size="md" />
                <div className="hidden xl:block">
                  <span className="text-sm font-semibold tracking-tight block leading-none whitespace-nowrap">
                    TAThouse
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    All Brands Home
                  </span>
                </div>
              </Link>

              <div className="h-6 w-px bg-slate-200 dark:bg-slate-700 hidden md:block" />

              <div className="flex items-center gap-2 min-w-0 overflow-hidden">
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
                  className="min-w-0 max-w-[8rem] lg:max-w-[7rem] xl:max-w-[10rem] truncate rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 sm:px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 focus-visible:border-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  {allBrands.map((brand) => (
                    <option key={brand.id} value={brand.slug}>
                      {brand.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/*
              Main nav - desktop.
              max-w-7xl caps this bar's content box at 1216px for EVERY viewport
              from 1280 up, so a 13"/15" MacBook Air, a 1366 laptop and a 27"
              monitor all have the same budget - which is why the old
              xl:text-sm / xl:px-3 step-up is what pushed "AI Co-Pilot" out of
              the bar on an Air, and why deferring to 2xl only moves the clipping
              to 1536. The sizing is fixed at text-xs for all widths instead;
              shrink-0 keeps each link whole and the brand switcher to the left,
              which is the flex-1 min-w-0 half, is the release valve.
            */}
            <nav className="hidden lg:flex items-center gap-0.5 shrink-0">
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
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium whitespace-nowrap transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                      isActive
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/*
              The same four controls at every width. Share and the bell are daily,
              so they stay in the bar; Portal Preview, brand switching and the
              email/role card are occasional and live in the Account drawer you
              open from "More". There is no 2xl reveal: at 1536 the bar is still
              1216px, and adding a Portal Preview pill (124) plus the email card
              (140) pushed the cluster to 500px, which squeezed the brand switcher
              to nothing and made it paint over the Tracker link.
            */}
            <div className="flex items-center gap-1.5 sm:gap-2 xl:gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                title="Share Brand Link & Manage Access"
                className="inline-flex items-center gap-1.5 rounded-full bg-sky-600 px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-sky-500 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
              >
                <Share2 className="h-3.5 w-3.5 shrink-0" />
                <span>Share</span>
              </button>

              <NotificationsBell />

              <button
                type="button"
                onClick={() => setMoreOpen(true)}
                aria-label="Account and portal options"
                title="Account and portal options"
                className="inline-flex 2xl:hidden items-center rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>

              <form action="/auth/signout" method="post" className="shrink-0">
                <button
                  type="submit"
                  title="Sign out"
                  aria-label="Sign out"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                >
                  <LogOut className="h-3.5 w-3.5 shrink-0" />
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

      {/*
        Everything the bar drops below xl lives here, so no width loses access
        to the account block or the client portal.
      */}
      <SlideOverDrawer
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        side="right"
        size="sm"
        title="Account"
        description="Sign-in details and shortcuts hidden from the header at this width."
      >
        <div className="space-y-5 p-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center gap-2">
              <UserRound className="h-4 w-4 shrink-0 text-slate-400" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900">
                {userEmail}
              </span>
            </div>
            <span className="mt-1 inline-block text-[11px] uppercase tracking-wider font-semibold text-emerald-700">
              {userRole === "agency_admin" ? "Admin" : "Internal"}
            </span>
          </div>

          <div>
            <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 mb-2">
              Client portal
            </p>
            <Link
              href={`/portal/${activeBrand.slug}/scripts`}
              onClick={() => setMoreOpen(false)}
              className="inline-flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              Preview {activeBrand.name}
              <ExternalLink className="h-4 w-4 shrink-0" />
            </Link>
          </div>

          <div>
            <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 mb-2">
              Switch brand
            </p>
            <ul className="space-y-1.5">
              {allBrands.map((brand) => (
                <li key={brand.id}>
                  <Link
                    href={`/${brand.slug}/tracker`}
                    onClick={() => setMoreOpen(false)}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                      brand.slug === activeBrand.slug
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {brand.logo_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={brand.logo_url}
                        alt=""
                        className="h-6 w-6 rounded-md object-cover border border-slate-200 bg-white shrink-0"
                      />
                    ) : (
                      <ShieldCheck className="h-4 w-4 shrink-0 text-slate-400" />
                    )}
                    <span className="min-w-0 flex-1 truncate">{brand.name}</span>
                    {brand.slug === activeBrand.slug && (
                      <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                        Current
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              Sign out
            </button>
          </form>
        </div>
      </SlideOverDrawer>
    </>
  );
}
