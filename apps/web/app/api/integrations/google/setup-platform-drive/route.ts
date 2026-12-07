import { NextRequest, NextResponse } from "next/server";
import { getSessionContext, isAgencyRole } from "@/lib/auth";
import { setupPlatformDriveHierarchy } from "@/lib/integrations/google-workspace";
import { recordActivityNotification } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const context = await getSessionContext();
  if (!context || !context.profile || !isAgencyRole(context.profile.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    brandSlug?: string;
  } | null;

  const brandSlug = body?.brandSlug?.trim();
  if (!brandSlug) {
    return NextResponse.json(
      { error: "brandSlug is required." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const { data: brand } = await supabase
    .from("brands")
    .select("id, name, slug")
    .eq("slug", brandSlug)
    .maybeSingle<{ id: string; name: string; slug: string }>();

  if (!brand) {
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  }

  try {
    const folders = await setupPlatformDriveHierarchy({
      brandId: brand.id,
      brandName: brand.name,
    });

    await recordActivityNotification({
      brandId: brand.id,
      actorId: context.userId,
      actorEmail: context.email,
      eventType: "integration_updated",
      title: `Google Drive folder ready: TAThouse / ${brand.name}`,
      description: folders.brandFolderUrl,
      metadata: {
        brandSlug: brand.slug,
        platformFolderId: folders.platformFolderId,
        brandFolderId: folders.brandFolderId,
      },
    });

    return NextResponse.json({ ok: true, ...folders });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Failed setting up TAThouse Drive folder.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
