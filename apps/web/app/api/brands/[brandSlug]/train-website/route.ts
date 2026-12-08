import { NextRequest, NextResponse } from "next/server";
import { getSessionContext, isAgencyRole } from "@/lib/auth";
import { trainBrandFromWebsite } from "@/lib/brand-scraper";
import { createClient } from "@/lib/supabase/server";
import type { Brand } from "@/types/database";

export const maxDuration = 60;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ brandSlug: string }> },
) {
  const context = await getSessionContext();
  if (!context || !context.profile || !isAgencyRole(context.profile.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { brandSlug } = await params;
  const supabase = await createClient();
  const { data: brand } = await supabase
    .from("brands")
    .select("*")
    .eq("slug", brandSlug)
    .maybeSingle<Brand>();

  if (!brand) {
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  }

  const body = (await request.json().catch(() => null)) as {
    websiteUrl?: string;
    overwriteLogo?: boolean;
  } | null;

  const websiteUrl = body?.websiteUrl?.trim() || brand.website_url || "";
  if (!websiteUrl) {
    return NextResponse.json(
      { error: "Please enter a website or Instagram URL first." },
      { status: 400 },
    );
  }

  const result = await trainBrandFromWebsite({
    brandId: brand.id,
    brandSlug: brand.slug,
    websiteUrl,
    overwriteLogo: Boolean(body?.overwriteLogo),
    actorId: context.userId,
    actorEmail: context.email,
  });

  if (!result.ok && result.status === "error") {
    return NextResponse.json(
      { error: result.message, result },
      { status: 422 },
    );
  }

  return NextResponse.json({ ok: true, result });
}
