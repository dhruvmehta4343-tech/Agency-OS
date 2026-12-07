import { NextRequest, NextResponse } from "next/server";
import { getSessionContext, isAgencyRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const context = await getSessionContext();
  if (!context) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isAgencyRole(context.profile?.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createClient();

  const [{ data: notifications, error }, { count: unreadCount }] =
    await Promise.all([
      supabase
        .from("activity_notifications")
        .select(
          "id, brand_id, actor_id, actor_email, event_type, title, description, metadata, is_read, created_at",
        )
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("activity_notifications")
        .select("id", { count: "exact", head: true })
        .eq("is_read", false),
    ]);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    notifications: notifications ?? [],
    unreadCount: unreadCount ?? 0,
  });
}

export async function PATCH(request: NextRequest) {
  const context = await getSessionContext();
  if (!context) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isAgencyRole(context.profile?.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as {
    id?: string;
    markAllRead?: boolean;
  } | null;

  const supabase = await createClient();

  if (body?.markAllRead) {
    const { error } = await supabase
      .from("activity_notifications")
      .update({ is_read: true })
      .eq("is_read", false);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (body?.id) {
    const { error } = await supabase
      .from("activity_notifications")
      .update({ is_read: true })
      .eq("id", body.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json(
    { error: "Provide id or markAllRead=true." },
    { status: 400 },
  );
}
