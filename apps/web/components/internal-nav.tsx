"use client";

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
  PlugZap,
} from "lucide-react";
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
    {
      href: `/${activeBrand.slug}/assistant`,
      label: "AI Co-Pilot",
      icon: Bot,
    },
    {
      href: `/${activeBrand.slug}/integrations`,
      label: "Integrations",
      icon: PlugZap,
    },
  ];

  function handleBrandSwitch(nextSlug: string) {
    const suffix = pathname.split("/").slice(2).join("/") || "tracker";
    router.push(`/${nextSlug}/${suffix}`);
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link
              href={`/${activeBrand.slug}/tracker`}
              className="flex items-center gap-2.5 text-slate-900"
            >
              <div className="h-9 w-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-sm">
                <Layers3 className="h-5 w-5" />
              </div>
              <div className="hidden sm:block">
                <span className="text-sm font-semibold tracking-tight block leading-none">
                  TAThouse
                </span>
                <span className="text-[11px] text-slate-500">
                  Internal Workspace
                </span>
              </div>
            </Link>

            <div className="h-6 w-px bg-slate-200 hidden sm:block" />

            <div className="flex items-center gap-2">
              <label htmlFor="brand-switcher" className="sr-only">
                Active Brand
              </label>
              <select
                id="brand-switcher"
                value={activeBrand.slug}
                onChange={(e) => handleBrandSwitch(e.target.value)}
                className="max-w-[155px] sm:max-w-none truncate rounded-lg border border-slate-200 bg-slate-50 px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-800 hover:bg-slate-100 focus:border-emerald-500 focus:outline-none"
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
              const isActive = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive
                      ? "bg-emerald-50 text-emerald-700"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href={`/portal/${activeBrand.slug}/scripts`}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
            >
              Client Portal Preview
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>

            <div className="hidden xl:flex flex-col items-end">
              <span className="text-xs font-medium text-slate-800 max-w-[160px] truncate">
                {userEmail}
              </span>
              <span className="text-[11px] uppercase tracking-wider text-emerald-700 font-semibold">
                {userRole.replace("_", " ")}
              </span>
            </div>

            <form action="/auth/signout" method="post">
              <button
                type="submit"
                title="Sign out"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </form>
          </div>
        </div>

        <nav className="flex lg:hidden items-center gap-1 pb-2 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition ${
                  isActive
                    ? "bg-emerald-50 text-emerald-700"
                    : "text-slate-600 hover:bg-slate-100"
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
  );
}
