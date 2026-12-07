import { NextResponse, type NextRequest } from "next/server";
import { getSessionContext, isAgencyRole } from "@/lib/auth";
import { syncMetaInstagramInsights } from "@/lib/integrations/meta";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  try {
    const context = await getSessionContext();
    if (!context) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!context.profile || !isAgencyRole(context.profile.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = (await request.json().catch(() => null)) as {
      brandSlug?: string;
    } | null;
    const brandSlug = body?.brandSlug?.trim() || "better-nutrition";

    const supabase = await createClient();
    const { data: brand } = await supabase
      .from("brands")
      .select("id, name")
      .eq("slug", brandSlug)
      .maybeSingle<{ id: string; name: string }>();

    if (!brand) {
      return NextResponse.json({ error: "Brand not found." }, { status: 404 });
    }

    const summary = await syncMetaInstagramInsights({
      brandId: brand.id,
      brandName: brand.name,
      userId: context.userId,
    });

    return NextResponse.json({ ok: true, ...summary });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Meta Graph API sync failed.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
