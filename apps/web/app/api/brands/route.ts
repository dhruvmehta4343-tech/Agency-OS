import { after, NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { getSessionContext, isAgencyRole } from "@/lib/auth";
import {
  GENERIC_COMPLIANCE_RULES,
  GENERIC_CONTENT_PILLARS,
  brandProfileForSlug,
} from "@/lib/brand-defaults";
import { parseInstagramHandle, trainBrandFromWebsite } from "@/lib/brand-scraper";
import { recordActivityNotification } from "@/lib/notifications";
import {
  DEFAULT_BRAND_AI_SETTINGS,
  getAllBrandsCached,
  getPlatformSettingsCached,
} from "@/lib/settings";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Brand, ContentItem } from "@/types/database";

// Background AI training for a new brand runs after the response is sent, but
// still inside this route's window (see app/guides/background-jobs.md).
export const maxDuration = 60;

function slugifyBrandName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function normalizeSourceUrl(raw: string | undefined | null): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

export async function GET() {
  const context = await getSessionContext();
  if (!context || !context.profile || !isAgencyRole(context.profile.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = await createClient();
  const [brands, { data: items }] = await Promise.all([
    getAllBrandsCached(),
    supabase
      .from("content_items")
      .select("brand_id, status, updated_at")
      .returns<Pick<ContentItem, "brand_id" | "status" | "updated_at">[]>(),
  ]);

  const statsByBrand = new Map<
    string,
    {
      total: number;
      pendingReview: number;
      scheduled: number;
      latestUpdate: string | null;
    }
  >();

  for (const item of items ?? []) {
    const existing = statsByBrand.get(item.brand_id) ?? {
      total: 0,
      pendingReview: 0,
      scheduled: 0,
      latestUpdate: null,
    };
    existing.total += 1;
    if (item.status === "client_review") existing.pendingReview += 1;
    if (item.status === "scheduled") existing.scheduled += 1;
    if (!existing.latestUpdate || item.updated_at > existing.latestUpdate) {
      existing.latestUpdate = item.updated_at;
    }
    statsByBrand.set(item.brand_id, existing);
  }

  return NextResponse.json(
    {
      brands: brands.map((brand) => ({
        ...brand,
        stats: statsByBrand.get(brand.id) ?? {
          total: 0,
          pendingReview: 0,
          scheduled: 0,
          latestUpdate: brand.updated_at,
        },
      })),
    },
    {
      headers: {
        "Cache-Control": "private, max-age=15, stale-while-revalidate=60",
      },
    },
  );
}

export async function POST(request: NextRequest) {
  const context = await getSessionContext();
  if (!context || !context.profile || !isAgencyRole(context.profile.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const platformSettings = await getPlatformSettingsCached();
  if (
    context.profile.role !== "agency_admin" &&
    !platformSettings.allow_internal_brand_creation
  ) {
    return NextResponse.json(
      {
        error:
          "Creating new brands is currently restricted to Admins in Platform Settings.",
      },
      { status: 403 },
    );
  }

  const body = (await request.json().catch(() => null)) as {
    name?: string;
    slug?: string;
    industry?: string;
    website_url?: string;
    logo_url?: string;
  } | null;

  const name = body?.name?.trim() ?? "";
  if (!name) {
    return NextResponse.json(
      { error: "Brand name is required." },
      { status: 400 },
    );
  }

  const slug = slugifyBrandName(body?.slug?.trim() || name);
  if (!slug) {
    return NextResponse.json(
      { error: "Could not derive a valid URL slug for this brand name." },
      { status: 400 },
    );
  }

  const sourceUrl = normalizeSourceUrl(body?.website_url);
  const sourceIsInstagram = parseInstagramHandle(sourceUrl ?? "") !== null;
  const knownProfile = brandProfileForSlug(slug);

  const supabase = await createClient();
  const { data: brand, error } = await supabase
    .from("brands")
    .insert({
      slug,
      name,
      industry: body?.industry?.trim() || null,
      website_url: sourceUrl,
      logo_url: body?.logo_url?.trim() || null,
      link_access_mode: "restricted",
      settings: {
        brand_accent: "#059669",
        default_platform: "instagram_reel",
        pillars: knownProfile
          ? [...knownProfile.pillars]
          : [...GENERIC_CONTENT_PILLARS],
        compliance_rules: knownProfile
          ? knownProfile.rules.map((rule) => ({ ...rule }))
          : GENERIC_COMPLIANCE_RULES.map((rule) => ({ ...rule })),
        ai_training: {
          status: sourceUrl ? "pending" : "unconfigured",
          mode: sourceIsInstagram ? "instagram" : "website",
          source_url: sourceUrl,
          note: sourceUrl
            ? "AI extraction queued in the background after brand creation."
            : "No website or Instagram URL provided. Using generic pillars and compliance rules.",
        },
        ai: {
          ...DEFAULT_BRAND_AI_SETTINGS,
          research_cadence: platformSettings.default_ai_cadence,
          analytics_cadence: platformSettings.default_ai_cadence,
        },
      },
    })
    .select("*")
    .single<Brand>();

  if (error || !brand) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create brand." },
      { status: 400 },
    );
  }

  // Seed initial brand brain docs so AI Copilot & AI Script Checker have immediate context
  const db = createAdminClient() ?? supabase;
  await db.from("brand_docs").insert([
    {
      brand_id: brand.id,
      slug: "positioning",
      title: `${brand.name} Positioning & Voice`,
      doc_type: "positioning",
      content: [
        `# ${brand.name}`,
        brand.industry ? `Industry: ${brand.industry}` : "",
        brand.website_url ? `Website: ${brand.website_url}` : "",
        "",
        "## Brand Voice & Messaging Principles",
        "- Clear, verifiable claims only — no guarantees, medical claims, or unverified superlatives.",
        "- Hook viewers in the first 2 seconds with a concrete customer problem or insight.",
        "- These are starter principles. AI training from the brand's website or Instagram profile replaces them with brand-specific facts.",
      ]
        .filter(Boolean)
        .join("\n"),
    },
  ]);

  revalidateTag("brands", "max");

  await recordActivityNotification({
    brandId: brand.id,
    actorId: context.userId,
    actorEmail: context.email,
    eventType: "integration_updated",
    title: `New Brand Created: ${brand.name}`,
    description: `${context.email} added ${brand.name} (/${brand.slug}) to TAThouse.`,
    metadata: { brandSlug: brand.slug },
  });

  if (brand.website_url) {
    after(async () => {
      try {
        await trainBrandFromWebsite({
          brandId: brand.id,
          brandSlug: brand.slug,
          websiteUrl: brand.website_url,
          overwriteLogo: !brand.logo_url,
          actorId: context.userId,
          actorEmail: context.email,
        });
      } catch (err) {
        console.error("Background website training error:", err);
      }
    });
  }

  return NextResponse.json({ brand }, { status: 201 });
}
