import { NextRequest, NextResponse } from "next/server";
import { getSessionContext, isAgencyRole } from "@/lib/auth";
import { detectVerifiedImageFormat } from "@/lib/image-validation";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const context = await getSessionContext();
  if (!context || !context.profile || !isAgencyRole(context.profile.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  const slugHint =
    String(formData?.get("slug") ?? "brand")
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "brand";

  if (!(file instanceof Blob)) {
    return NextResponse.json(
      { error: "Image file is required." },
      { status: 400 },
    );
  }

  if (file.size === 0 || file.size > 2 * 1024 * 1024) {
    return NextResponse.json(
      { error: "Logo must be smaller than 2 MB after WebP optimization." },
      { status: 400 },
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  const detected = detectVerifiedImageFormat(new Uint8Array(arrayBuffer));
  if (!detected) {
    return NextResponse.json(
      { error: "Unsupported image format. Upload PNG, JPEG, GIF, or WebP." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const objectPath = `${slugHint}-${Date.now()}.${detected.ext}`;

  const { error: uploadError } = await supabase.storage
    .from("brand-assets")
    .upload(objectPath, arrayBuffer, {
      contentType: detected.mime,
      cacheControl: "31536000",
      upsert: true,
    });

  if (uploadError) {
    return NextResponse.json(
      { error: uploadError.message },
      { status: 500 },
    );
  }

  const { data: urlData } = supabase.storage
    .from("brand-assets")
    .getPublicUrl(objectPath);

  return NextResponse.json({ url: urlData.publicUrl });
}
