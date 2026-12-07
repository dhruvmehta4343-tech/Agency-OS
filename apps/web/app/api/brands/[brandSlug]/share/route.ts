import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { getSessionContext, isAgencyRole } from "@/lib/auth";
import {
  getValidGoogleAccessToken,
  sendRawGmailMessage,
} from "@/lib/integrations/google-workspace";
import { recordActivityNotification } from "@/lib/notifications";
import { OWNER_ADMIN_EMAIL } from "@/lib/settings";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Brand, BrandInvite, Profile, UserRole } from "@/types/database";

async function resolveBrandForShare(brandSlug: string) {
  const supabase = await createClient();
  const { data: brand } = await supabase
    .from("brands")
    .select("id, slug, name, link_access_mode")
    .eq("slug", brandSlug)
    .maybeSingle<
      Pick<Brand, "id" | "slug" | "name" | "link_access_mode">
    >();
  return { supabase, brand };
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ brandSlug: string }> },
) {
  const context = await getSessionContext();
  if (!context || !context.profile || !isAgencyRole(context.profile.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { brandSlug } = await params;
  const { supabase, brand } = await resolveBrandForShare(brandSlug);
  if (!brand) {
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  }

  const [{ data: invites }, { data: profiles }] = await Promise.all([
    supabase
      .from("brand_invites")
      .select("*")
      .eq("brand_id", brand.id)
      .order("created_at", { ascending: false })
      .returns<BrandInvite[]>(),
    supabase
      .from("profiles")
      .select("id, email, full_name, role, brand_id")
      .or(`role.in.(agency_admin,agency_member),brand_id.eq.${brand.id}`)
      .order("role", { ascending: true })
      .returns<Pick<Profile, "id" | "email" | "full_name" | "role" | "brand_id">[]>(),
  ]);

  return NextResponse.json({
    brand,
    invites: invites ?? [],
    members: profiles ?? [],
    callerRole: context.profile.role,
  });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ brandSlug: string }> },
) {
  const context = await getSessionContext();
  if (!context || !context.profile || !isAgencyRole(context.profile.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { brandSlug } = await params;
  const { supabase, brand } = await resolveBrandForShare(brandSlug);
  if (!brand) {
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  }

  const body = (await request.json().catch(() => null)) as {
    email?: string;
    role?: UserRole;
    notifyByEmail?: boolean;
  } | null;

  const email = body?.email?.trim().toLowerCase() ?? "";
  const assignedRole = body?.role ?? "client";

  if (!email || !email.includes("@")) {
    return NextResponse.json(
      { error: "Enter a valid Gmail or email address." },
      { status: 400 },
    );
  }

  if (!["client", "agency_member", "agency_admin"].includes(assignedRole)) {
    return NextResponse.json({ error: "Invalid role." }, { status: 400 });
  }

  if (
    assignedRole === "agency_admin" &&
    context.profile.role !== "agency_admin"
  ) {
    return NextResponse.json(
      { error: "Only Admins can invite or assign Admin roles." },
      { status: 403 },
    );
  }

  if (email === OWNER_ADMIN_EMAIL && assignedRole !== "agency_admin") {
    return NextResponse.json(
      { error: "Owner admin role cannot be downgraded." },
      { status: 400 },
    );
  }

  // Upsert invite by (brand_id, lower(email))
  const { data: existingInvite } = await supabase
    .from("brand_invites")
    .select("id")
    .eq("brand_id", brand.id)
    .ilike("email", email)
    .maybeSingle<{ id: string }>();

  let savedInvite: BrandInvite | null = null;
  if (existingInvite) {
    const { data, error } = await supabase
      .from("brand_invites")
      .update({ assigned_role: assignedRole, invited_by: context.userId })
      .eq("id", existingInvite.id)
      .select("*")
      .single<BrandInvite>();
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    savedInvite = data;
  } else {
    const { data, error } = await supabase
      .from("brand_invites")
      .insert({
        brand_id: brand.id,
        email,
        assigned_role: assignedRole,
        invited_by: context.userId,
      })
      .select("*")
      .single<BrandInvite>();
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    savedInvite = data;
  }

  // If the invited user already has a profile and caller is agency_admin, sync immediately
  const admin = createAdminClient();
  if (admin && context.profile.role === "agency_admin") {
    const { data: existingProfile } = await admin
      .from("profiles")
      .select("id")
      .ilike("email", email)
      .maybeSingle<{ id: string }>();

    if (existingProfile) {
      await admin
        .from("profiles")
        .update({
          role: assignedRole,
          brand_id: assignedRole === "client" ? brand.id : null,
        })
        .eq("id", existingProfile.id);
    }
  }

  let emailSent = false;
  if (body?.notifyByEmail !== false) {
    const googleAuth = await getValidGoogleAccessToken(brand.id);
    if (googleAuth) {
      const origin =
        process.env.NEXT_PUBLIC_APP_URL?.trim() || request.nextUrl.origin;
      const shareUrl = `${origin}/b/${brand.slug}`;
      const roleLabel =
        assignedRole === "client"
          ? "Client Reviewer"
          : assignedRole === "agency_admin"
            ? "Admin"
            : "Internal Team Member";
      const sent = await sendRawGmailMessage({
        accessToken: googleAuth.accessToken,
        recipients: [email],
        subject: `[TAThouse] ${context.email} shared "${brand.name}" with you`,
        body: [
          `Hi,`,
          "",
          `${context.email} invited you to ${brand.name} on TAThouse as ${roleLabel}.`,
          "",
          `Open workspace link: ${shareUrl}`,
          "",
          `Sign in with this email address (${email}) using Google to enter directly.`,
        ].join("\r\n"),
      }).catch(() => ({ ok: false }));
      emailSent = sent.ok;
    }
  }

  await recordActivityNotification({
    brandId: brand.id,
    actorId: context.userId,
    actorEmail: context.email,
    eventType: "integration_updated",
    title: `Shared ${brand.name} with ${email}`,
    description: `Assigned role: ${assignedRole.replace("_", " ")}`,
    metadata: { brandSlug: brand.slug, invitedEmail: email, assignedRole },
  });

  return NextResponse.json({ invite: savedInvite, emailSent });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ brandSlug: string }> },
) {
  const context = await getSessionContext();
  if (!context || !context.profile || !isAgencyRole(context.profile.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { brandSlug } = await params;
  const { supabase, brand } = await resolveBrandForShare(brandSlug);
  if (!brand) {
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  }

  const body = (await request.json().catch(() => null)) as {
    link_access_mode?: "restricted" | "anyone_with_link";
  } | null;

  if (
    body?.link_access_mode !== "restricted" &&
    body?.link_access_mode !== "anyone_with_link"
  ) {
    return NextResponse.json(
      { error: "Invalid link_access_mode." },
      { status: 400 },
    );
  }

  const { error } = await supabase
    .from("brands")
    .update({ link_access_mode: body.link_access_mode })
    .eq("id", brand.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  revalidateTag("brands", "max");
  return NextResponse.json({ ok: true, link_access_mode: body.link_access_mode });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ brandSlug: string }> },
) {
  const context = await getSessionContext();
  if (!context || !context.profile || !isAgencyRole(context.profile.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { brandSlug } = await params;
  const { supabase, brand } = await resolveBrandForShare(brandSlug);
  if (!brand) {
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  }

  const inviteId = request.nextUrl.searchParams.get("inviteId");
  if (!inviteId) {
    return NextResponse.json(
      { error: "inviteId query parameter is required." },
      { status: 400 },
    );
  }

  const { error } = await supabase
    .from("brand_invites")
    .delete()
    .eq("id", inviteId)
    .eq("brand_id", brand.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
