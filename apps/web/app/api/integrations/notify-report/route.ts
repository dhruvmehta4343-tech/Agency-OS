import { NextResponse, type NextRequest } from "next/server";
import { getSessionContext, isAgencyRole } from "@/lib/auth";
import { sendReportEmailDigest } from "@/lib/integrations/google-workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Report } from "@/types/database";

export async function POST(request: NextRequest) {
  try {
    const workerSecret = process.env.TATHOUSE_WORKER_SECRET?.trim();
    const providedSecret = request.headers.get("x-tathouse-worker-secret")?.trim();
    const isWorkerAuthorized = Boolean(
      workerSecret && providedSecret && workerSecret === providedSecret,
    );

    if (!isWorkerAuthorized) {
      const context = await getSessionContext();
      if (!context) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      if (!context.profile || !isAgencyRole(context.profile.role)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const body = (await request.json().catch(() => null)) as {
      brandSlug?: string;
      reportId?: string;
    } | null;

    const brandSlug = body?.brandSlug?.trim() || "better-nutrition";
    const reportId = body?.reportId?.trim();
    if (!reportId) {
      return NextResponse.json(
        { error: "reportId is required." },
        { status: 400 },
      );
    }

    const supabase = isWorkerAuthorized
      ? (createAdminClient() ?? (await createClient()))
      : await createClient();

    const { data: brand } = await supabase
      .from("brands")
      .select("id, slug, name")
      .eq("slug", brandSlug)
      .maybeSingle<{ id: string; slug: string; name: string }>();

    if (!brand) {
      return NextResponse.json({ error: "Brand not found." }, { status: 404 });
    }

    const { data: report } = await supabase
      .from("reports")
      .select("*")
      .eq("id", reportId)
      .eq("brand_id", brand.id)
      .maybeSingle<Report>();

    if (!report) {
      return NextResponse.json({ error: "Report not found." }, { status: 404 });
    }

    const result = await sendReportEmailDigest({
      brandId: brand.id,
      brandName: brand.name,
      brandSlug: brand.slug,
      report,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 502 });
    }

    return NextResponse.json(result);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed sending report digest.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
