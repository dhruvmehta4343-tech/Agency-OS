import {
  InternalHomeGrid,
  type BrandWithStats,
} from "@/components/internal-home-grid";
import { requireInternalSession } from "@/lib/auth";
import { getPlatformSettingsCached } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import type { ContentItem } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function InternalHomePage() {
  const { context, allBrands } = await requireInternalSession();
  const [platformSettings, supabase] = await Promise.all([
    getPlatformSettingsCached(),
    createClient(),
  ]);

  const { data: items } = await supabase
    .from("content_items")
    .select("brand_id, status, updated_at")
    .returns<Pick<ContentItem, "brand_id" | "status" | "updated_at">[]>();

  const statsMap = new Map<
    string,
    {
      total: number;
      pendingReview: number;
      scheduled: number;
      latestUpdate: string;
    }
  >();

  for (const item of items ?? []) {
    const cur = statsMap.get(item.brand_id) ?? {
      total: 0,
      pendingReview: 0,
      scheduled: 0,
      latestUpdate: item.updated_at,
    };
    cur.total += 1;
    if (item.status === "client_review") cur.pendingReview += 1;
    if (item.status === "scheduled") cur.scheduled += 1;
    if (item.updated_at > cur.latestUpdate) cur.latestUpdate = item.updated_at;
    statsMap.set(item.brand_id, cur);
  }

  const brandsWithStats: BrandWithStats[] = allBrands.map((brand) => ({
    ...brand,
    stats: statsMap.get(brand.id) ?? {
      total: 0,
      pendingReview: 0,
      scheduled: 0,
      latestUpdate: brand.updated_at,
    },
  }));

  const canCreateBrands =
    context.profile?.role === "agency_admin" ||
    platformSettings.allow_internal_brand_creation;

  return (
    <InternalHomeGrid
      brands={brandsWithStats}
      userEmail={context.email}
      userRole={context.profile!.role}
      canCreateBrands={canCreateBrands}
    />
  );
}
