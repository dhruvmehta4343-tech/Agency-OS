"use server";

import { revalidatePath } from "next/cache";
import { requireClientPortalAccess } from "@/lib/auth";
import { recordActivityNotification } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";

export interface ClientActionResult {
  ok: boolean;
  error?: string;
}

export async function approveScriptAction(
  brandSlug: string,
  itemId: string,
): Promise<ClientActionResult> {
  const { brand, context } = await requireClientPortalAccess(brandSlug);
  const supabase = await createClient();

  const { error } = await supabase
    .from("content_items")
    .update({
      status: "approved",
      approved_at: new Date().toISOString(),
      approved_by: context.userId,
    })
    .eq("id", itemId)
    .eq("brand_id", brand.id)
    .in("status", ["client_review", "approved"]);

  if (error) {
    return { ok: false, error: error.message };
  }

  await recordActivityNotification({
    brandId: brand.id,
    actorId: context.userId,
    actorEmail: context.email,
    eventType: "script_approved",
    title: "Client approved script",
    description: `${brand.name} (${itemId.slice(0, 8)}) approved in Client Portal.`,
    metadata: { contentItemId: itemId, brandSlug },
  });

  revalidatePath(`/portal/${brandSlug}/scripts`);
  revalidatePath(`/portal/${brandSlug}/tracker`);
  revalidatePath(`/${brandSlug}/tracker`);
  revalidatePath(`/${brandSlug}/calendar`);
  return { ok: true };
}

export async function requestEditsAction(
  brandSlug: string,
  itemId: string,
  feedback: string,
): Promise<ClientActionResult> {
  const trimmed = feedback.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: "Please enter revision notes before requesting edits.",
    };
  }

  const { brand, context } = await requireClientPortalAccess(brandSlug);
  const supabase = await createClient();

  const { error } = await supabase
    .from("content_items")
    .update({
      status: "drafting",
      client_feedback: trimmed,
      feedback_requested_at: new Date().toISOString(),
    })
    .eq("id", itemId)
    .eq("brand_id", brand.id)
    .in("status", ["client_review", "approved"]);

  if (error) {
    return { ok: false, error: error.message };
  }

  await recordActivityNotification({
    brandId: brand.id,
    actorId: context.userId,
    actorEmail: context.email,
    eventType: "edits_requested",
    title: "Client requested script edits",
    description: `${brand.name}: "${trimmed.slice(0, 120)}"`,
    metadata: { contentItemId: itemId, brandSlug },
  });

  revalidatePath(`/portal/${brandSlug}/scripts`);
  revalidatePath(`/portal/${brandSlug}/tracker`);
  revalidatePath(`/${brandSlug}/tracker`);
  revalidatePath(`/${brandSlug}/calendar`);
  return { ok: true };
}
