"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Calendar,
  CheckSquare,
  ExternalLink,
  Loader2,
  LogOut,
  Plus,
  Search,
  Settings,
  Share2,
  Sparkles,
  X,
} from "lucide-react";
import { ImageDropzone } from "@/components/image-dropzone";
import { NotificationsBell } from "@/components/notifications-bell";
import { ShareBrandModal } from "@/components/share-brand-modal";
import { TAThouseLogo } from "@/components/tathouse-logo";
import type { ConvertedWebPResult } from "@/lib/image-webp";
import { parseBrandAISettings } from "@/lib/settings";
import type { Brand, UserRole } from "@/types/database";

export interface BrandWithStats extends Brand {
  stats: {
    total: number;
    pendingReview: number;
    scheduled: number;
    latestUpdate: string;
  };
}

interface InternalHomeGridProps {
  brands: BrandWithStats[];
  userEmail: string;
  userRole: UserRole;
  canCreateBrands: boolean;
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

function formatDateCompact(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
    });
  } catch {
    return "Recently";
  }
}

export function InternalHomeGrid({
  brands: initialBrands,
  userEmail,
  userRole,
  canCreateBrands,
}: InternalHomeGridProps) {
  const router = useRouter();
  const [brands, setBrands] = useState<BrandWithStats[]>(initialBrands);
  const [search, setSearch] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [shareTarget, setShareTarget] = useState<BrandWithStats | null>(null);

  const [newName, setNewName] = useState("");
  const [newIndustry, setNewIndustry] = useState("");
  const [newWebsite, setNewWebsite] = useState("");
  const [newLogoUrl, setNewLogoUrl] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const filteredBrands = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return brands;
    return brands.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        (b.industry ?? "").toLowerCase().includes(q) ||
        b.slug.toLowerCase().includes(q),
    );
  }, [brands, search]);

  const totalPendingReview = useMemo(
    () => brands.reduce((sum, b) => sum + b.stats.pendingReview, 0),
    [brands],
  );
  const totalScheduled = useMemo(
    () => brands.reduce((sum, b) => sum + b.stats.scheduled, 0),
    [brands],
  );

  async function uploadLogoToSupabase(converted: ConvertedWebPResult): Promise<string> {
    const formData = new FormData();
    formData.append("file", converted.blob, converted.fileName);
    formData.append("slug", newName.trim() || "brand");

    const res = await fetch("/api/brands/upload-logo", {
      method: "POST",
      body: formData,
    });
    const data = (await res.json().catch(() => null)) as {
      url?: string;
      error?: string;
    } | null;
    if (!res.ok || !data?.url) {
      throw new Error(data?.error ?? "Logo upload failed.");
    }
    return data.url;
  }

  async function handleCreateBrand() {
    if (!newName.trim()) {
      setCreateError("Brand name is required.");
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const res = await fetch("/api/brands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          industry: newIndustry.trim() || null,
          website_url: newWebsite.trim() || null,
          logo_url: newLogoUrl.trim() || null,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        brand?: Brand;
        error?: string;
      } | null;
      if (!res.ok || !data?.brand) {
        setCreateError(data?.error ?? "Failed to create brand.");
        return;
      }

      const created: BrandWithStats = {
        ...data.brand,
        stats: {
          total: 0,
          pendingReview: 0,
          scheduled: 0,
          latestUpdate: data.brand.created_at,
        },
      };
      setBrands((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setShowCreateModal(false);
      setNewName("");
      setNewIndustry("");
      setNewWebsite("");
      setNewLogoUrl("");
      router.push(`/${data.brand.slug}/tracker`);
    } catch {
      setCreateError("Network error creating brand.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Google-Workspace-style Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <TAThouseLogo variant="badge" size="md" />
            <div>
              <p className="text-sm font-bold leading-tight">TAThouse</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                Brand Workspaces
              </p>
            </div>
          </div>

          <div className="hidden md:flex flex-1 max-w-md mx-4">
            <div className="relative w-full">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search brands..."
                className="w-full rounded-full border border-slate-200 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-800 pl-9 pr-4 py-2 text-sm focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {canCreateBrands && (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-500 transition"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">New Brand</span>
                <span className="sm:hidden">New</span>
              </button>
            )}

            <NotificationsBell />

            <Link
              href="/settings"
              title="Platform & Personal Settings"
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
            >
              <Settings className="h-4 w-4" />
            </Link>

            <div className="hidden lg:flex flex-col items-end">
              <span className="text-xs font-medium max-w-[150px] truncate">
                {userEmail}
              </span>
              <span className="text-[10px] uppercase tracking-wider font-semibold text-emerald-700 dark:text-emerald-400">
                {userRole === "agency_admin" ? "Admin" : "Internal"}
              </span>
            </div>

            <form action="/auth/signout" method="post">
              <button
                type="submit"
                title="Sign out"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Mobile search */}
        <div className="md:hidden">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search brands..."
              className="w-full rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-4 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Overview KPI Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Active TAThouse Brands
            </p>
            <p className="mt-1 text-2xl font-bold">{brands.length}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Pending Client Review
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400">
              {totalPendingReview}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Scheduled Across Brands
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {totalScheduled}
            </p>
          </div>
        </section>

        {/* Brand Card Grid */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              All Brand Workspaces ({filteredBrands.length})
            </h1>
            <Link
              href="/settings"
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              Configure workspace defaults →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {canCreateBrands && (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="group min-h-[210px] rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-slate-900/40 p-6 flex flex-col items-center justify-center text-center gap-3 hover:border-emerald-500 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20 transition"
              >
                <div className="h-12 w-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition">
                  <Plus className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    Create a New Brand
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-[220px]">
                    Start a dedicated content workspace, client portal link, and AI Brain
                  </p>
                </div>
              </button>
            )}

            {filteredBrands.map((brand) => {
              const ai = parseBrandAISettings(brand.settings);
              return (
                <article
                  key={brand.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs hover:shadow-md transition flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {brand.logo_url ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={brand.logo_url}
                            alt={brand.name}
                            className="h-11 w-11 rounded-xl object-cover border border-slate-200 dark:border-slate-700 bg-white shrink-0"
                          />
                        ) : (
                          <div className="h-11 w-11 rounded-xl bg-emerald-600/10 dark:bg-emerald-500/20 border border-emerald-600/20 flex items-center justify-center text-sm font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                            {getInitials(brand.name) || "B"}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                            {brand.name}
                          </h2>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {brand.industry || `/${brand.slug}`}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShareTarget(brand)}
                        title="Share Brand Link & Permissions"
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                      >
                        <Share2 className="h-3 w-3 text-emerald-600" />
                        Share
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 px-2.5 py-2">
                        <p className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Total
                        </p>
                        <p className="text-sm font-bold">{brand.stats.total}</p>
                      </div>
                      <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 px-2.5 py-2">
                        <p className="text-[10px] uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1">
                          <CheckSquare className="h-2.5 w-2.5" />
                          Review
                        </p>
                        <p className="text-sm font-bold text-amber-800 dark:text-amber-300">
                          {brand.stats.pendingReview}
                        </p>
                      </div>
                      <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 px-2.5 py-2">
                        <p className="text-[10px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                          <Calendar className="h-2.5 w-2.5" />
                          Sched
                        </p>
                        <p className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
                          {brand.stats.scheduled}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>
                        Updated {formatDateCompact(brand.stats.latestUpdate)}
                      </span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1">
                        <Sparkles className="h-3 w-3 text-emerald-600" />
                        {ai.ai_enabled ? `${ai.research_cadence} AI` : "AI Off"}
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <Link
                      href={`/${brand.slug}/tracker`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-emerald-500 transition"
                    >
                      Open Workspace
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>

                    <div className="flex items-center gap-1.5">
                      <Link
                        href={`/portal/${brand.slug}/scripts`}
                        title="Client Portal Preview"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Portal
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                      <Link
                        href={`/${brand.slug}/settings`}
                        title="Brand Settings"
                        className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Settings className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </main>

      {/* Create Brand Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-5 py-4">
              <div>
                <h2 className="text-base font-bold">Add New Brand</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Creates a brand workspace, AI brain starter &amp; share link
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {createError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
                  {createError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Brand Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Aura Organics"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Industry (optional)
                  </label>
                  <input
                    type="text"
                    value={newIndustry}
                    onChange={(e) => setNewIndustry(e.target.value)}
                    placeholder="D2C Wellness"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Website or Instagram URL (optional)
                  </label>
                  <input
                    type="text"
                    inputMode="url"
                    value={newWebsite}
                    onChange={(e) => setNewWebsite(e.target.value)}
                    placeholder="https://brand.com or instagram.com/..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Creation stays instant. AI extracts brand logo, pillars &amp; compliance rules in the background.
                  </p>
                </div>
              </div>

              <ImageDropzone
                value={newLogoUrl}
                onChange={(url) => setNewLogoUrl(url)}
                uploadToServer={uploadLogoToSupabase}
                maxDimension={512}
                label="Brand Logo (optional — add now or later in Settings)"
                helperText="Any image converts cleanly to compressed WebP for fast loading."
              />
            </div>

            <div className="border-t border-slate-100 dark:border-slate-800 px-5 py-3.5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creating || !newName.trim()}
                onClick={handleCreateBrand}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Create Brand
              </button>
            </div>
          </div>
        </div>
      )}

      {shareTarget && (
        <ShareBrandModal
          open={Boolean(shareTarget)}
          onClose={() => setShareTarget(null)}
          brand={shareTarget}
          callerRole={userRole}
        />
      )}
    </div>
  );
}
