import { NextResponse, type NextRequest } from "next/server";
import { getSessionContext, isAgencyRole } from "@/lib/auth";
import { ensureContentDriveFolder } from "@/lib/integrations/google-workspace";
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
      contentId?: string;
      title?: string;
      scheduledDate?: string | null;
    } | null;

    const brandSlug = body?.brandSlug?.trim() || "better-nutrition";
    const contentId = body?.contentId?.trim();
    const title = body?.title?.trim() || "Content Item";

    const supabase = await createClient();
    const { data: brand } = await supabase
      .from("brands")
      .select("id, name")
      .eq("slug", brandSlug)
      .maybeSingle<{ id: string; name: string }>();

    if (!brand) {
      return NextResponse.json({ error: "Brand not found." }, { status: 404 });
    }

    const folder = await ensureContentDriveFolder({
      brandId: brand.id,
      brandName: brand.name,
      title,
      scheduledDate: body?.scheduledDate,
    });

    if (contentId) {
      const { data: item } = await supabase
        .from("content_items")
        .select("metadata")
        .eq("id", contentId)
        .eq("brand_id", brand.id)
        .maybeSingle<{ metadata: Record<string, unknown> }>();

      await supabase
        .from("content_items")
        .update({
          metadata: {
            ...(item?.metadata ?? {}),
            drive_folder_url: folder.folderUrl,
          },
        })
        .eq("id", contentId)
        .eq("brand_id", brand.id);
    }

    return NextResponse.json(folder);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed creating Drive folder.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
