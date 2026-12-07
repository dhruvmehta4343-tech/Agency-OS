import { NextRequest, NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { recordActivityNotification } from "@/lib/notifications";
import { OWNER_ADMIN_EMAIL } from "@/lib/settings";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Brand, BrandInvite, Profile, UserRole } from "@/types/database";

async function requireAdminContext() {
  const context = await getSessionContext();
  if (!context || !context.profile) {
    return {
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (context.profile.role !== "agency_admin") {
    return {
      error: NextResponse.json(
        { error: "Admin access required." },
        { status: 403 },
      ),
    };
  }
  return { context };
}

export async function GET() {
  const auth = await requireAdminContext();
  if ("error" in auth) return auth.error;

  const db = createAdminClient() ?? (await createClient());

  const [{ data: profiles }, { data: invites }, { data: brands }] =
    await Promise.all([
      db
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: true })
        .returns<Profile[]>(),
      db
        .from("brand_invites")
        .select("*")
        .order("created_at", { ascending: false })
        .returns<BrandInvite[]>(),
      db
        .from("brands")
        .select("id, slug, name")
        .order("name", { ascending: true })
        .returns<Pick<Brand, "id" | "slug" | "name">[]>(),
    ]);

  return NextResponse.json({
    profiles: profiles ?? [],
    invites: invites ?? [],
    brands: brands ?? [],
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminContext();
  if ("error" in auth) return auth.error;

  const body = (await request.json().catch(() => null)) as {
    email?: string;
    role?: UserRole;
    brandId?: string | null;
  } | null;

  const email = body?.email?.trim().toLowerCase() ?? "";
  const role: UserRole =
    body?.role === "agency_admin" ||
    body?.role === "agency_member" ||
    body?.role === "client"
      ? body.role
      : "agency_member";

  if (!email || !email.includes("@")) {
    return NextResponse.json(
      { error: "Valid Gmail or email address is required." },
      { status: 400 },
    );
  }

  const db = createAdminClient() ?? (await createClient());

  // Resolve target brand (required FK on brand_invites; internal users still get platform-wide access)
  let inviteBrandId = body?.brandId?.trim() || "";
  if (!inviteBrandId) {
    const { data: firstBrand } = await db
      .from("brands")
      .select("id")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle<{ id: string }>();
    inviteBrandId = firstBrand?.id ?? "";
  }

  if (!inviteBrandId) {
    return NextResponse.json(
      { error: "Create at least one brand before adding users." },
      { status: 400 },
    );
  }

  const { data: existingProfile } = await db
    .from("profiles")
    .select("id")
    .ilike("email", email)
    .maybeSingle<{ id: string }>();

  if (existingProfile) {
    const { error } = await db
      .from("profiles")
      .update({
        role,
        brand_id: role === "client" ? inviteBrandId : null,
      })
      .eq("id", existingProfile.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
  }

  const { data: existingInvite } = await db
    .from("brand_invites")
    .select("id")
    .eq("brand_id", inviteBrandId)
    .ilike("email", email)
    .maybeSingle<{ id: string }>();

  if (existingInvite) {
    await db
      .from("brand_invites")
      .update({
        assigned_role: role,
        invited_by: auth.context.userId,
        ...(existingProfile ? { accepted_at: new Date().toISOString() } : {}),
      })
      .eq("id", existingInvite.id);
  } else {
    await db.from("brand_invites").insert({
      brand_id: inviteBrandId,
      email,
      assigned_role: role,
      invited_by: auth.context.userId,
      ...(existingProfile ? { accepted_at: new Date().toISOString() } : {}),
    });
  }

  await recordActivityNotification({
    brandId: role === "client" ? inviteBrandId : null,
    actorId: auth.context.userId,
    actorEmail: auth.context.email,
    eventType: "integration_updated",
    title: `Admin added ${email} (${role.replace("_", " ")})`,
    description: existingProfile
      ? "Applied role immediately to existing account."
      : "Will apply automatically upon their Google Sign-In.",
  });

  return NextResponse.json({ ok: true, appliedImmediately: Boolean(existingProfile) });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdminContext();
  if ("error" in auth) return auth.error;

  const body = (await request.json().catch(() => null)) as {
    profileId?: string;
    role?: UserRole;
    brandId?: string | null;
  } | null;

  if (!body?.profileId || !body?.role) {
    return NextResponse.json(
      { error: "profileId and role are required." },
      { status: 400 },
    );
  }

  const db = createAdminClient() ?? (await createClient());
  const { data: target } = await db
    .from("profiles")
    .select("id, email, brand_id")
    .eq("id", body.profileId)
    .maybeSingle<Pick<Profile, "id" | "email" | "brand_id">>();

  if (!target) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  if (
    target.email?.toLowerCase() === OWNER_ADMIN_EMAIL &&
    body.role !== "agency_admin"
  ) {
    return NextResponse.json(
      { error: "Seeded Super Admin account cannot be demoted." },
      { status: 400 },
    );
  }

  let nextBrandId: string | null = null;
  if (body.role === "client") {
    nextBrandId = body.brandId || target.brand_id || null;
    if (!nextBrandId) {
      return NextResponse.json(
        { error: "Select a brand when assigning the Client role." },
        { status: 400 },
      );
    }
  }

  const { data: updated, error } = await db
    .from("profiles")
    .update({ role: body.role, brand_id: nextBrandId })
    .eq("id", target.id)
    .select("*")
    .single<Profile>();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await recordActivityNotification({
    brandId: nextBrandId,
    actorId: auth.context.userId,
    actorEmail: auth.context.email,
    eventType: "integration_updated",
    title: `Role changed: ${target.email} → ${body.role.replace("_", " ")}`,
    description: "Updated in Admin Access Settings.",
  });

  return NextResponse.json({ ok: true, profile: updated });
}
