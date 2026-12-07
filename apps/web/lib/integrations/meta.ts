import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { BrandIntegration } from "@/types/database";

interface IgMediaNode {
  id: string;
  caption?: string;
  media_type?: string;
  permalink?: string;
  timestamp?: string;
  like_count?: number;
  comments_count?: number;
}

export async function syncMetaInstagramInsights({
  brandId,
  brandName,
  userId,
}: {
  brandId: string;
  brandName: string;
  userId: string;
}) {
  const supabase = createAdminClient() ?? (await createClient());

  const { data: integration } = await supabase
    .from("brand_integrations")
    .select("*")
    .eq("brand_id", brandId)
    .eq("provider", "meta")
    .maybeSingle<BrandIntegration>();

  if (!integration) {
    throw new Error("Meta integration is not configured for this brand.");
  }

  const config = integration.config as {
    ig_business_account_id?: string;
  };
  const tokens = integration.tokens as {
    access_token?: string;
  };

  const igAccountId = config.ig_business_account_id?.trim();
  const accessToken = tokens.access_token?.trim();

  if (!igAccountId || !accessToken) {
    throw new Error(
      "Save both the Instagram Business Account ID and Meta Graph Access Token before syncing.",
    );
  }

  const mediaUrl = new URL(
    `https://graph.facebook.com/v21.0/${encodeURIComponent(igAccountId)}/media`,
  );
  mediaUrl.searchParams.set(
    "fields",
    "id,caption,media_type,permalink,timestamp,like_count,comments_count",
  );
  mediaUrl.searchParams.set("limit", "10");
  mediaUrl.searchParams.set("access_token", accessToken);

  const res = await fetch(mediaUrl.toString());
  const payload = (await res.json().catch(() => null)) as {
    data?: IgMediaNode[];
    error?: { message?: string };
  } | null;

  if (!res.ok || !payload?.data) {
    const errMsg =
      payload?.error?.message ?? "Failed querying Meta Instagram Graph API.";
    await supabase
      .from("brand_integrations")
      .update({
        status: "error",
        last_error: errMsg,
      })
      .eq("id", integration.id);
    throw new Error(errMsg);
  }

  const media = payload.data;
  const totalLikes = media.reduce((acc, m) => acc + (m.like_count ?? 0), 0);
  const totalComments = media.reduce(
    (acc, m) => acc + (m.comments_count ?? 0),
    0,
  );

  const today = new Date().toISOString().slice(0, 10);
  const markdownLines = media.map((m, idx) => {
    const snippet = (m.caption ?? "Untitled post")
      .replace(/\s+/g, " ")
      .slice(0, 70);
    return `${idx + 1}. **${m.media_type ?? "POST"}** — ${snippet} (${m.like_count ?? 0} likes, ${m.comments_count ?? 0} comments) · [View](${m.permalink ?? "#"})`;
  });

  const { data: createdReport, error: reportError } = await supabase
    .from("reports")
    .insert({
      brand_id: brandId,
      report_type: "weekly_analytics",
      title: `${brandName} — Meta Instagram Sync (${today})`,
      period_end: today,
      summary: `Synced ${media.length} recent Instagram posts (${totalLikes} total likes, ${totalComments} comments).`,
      content_markdown:
        markdownLines.length > 0
          ? `### Recent Instagram Posts Synced via Meta Graph API\n${markdownLines.join("\n")}`
          : "No recent Instagram media returned for this account.",
      metrics: {
        posts_synced: media.length,
        total_likes: totalLikes,
        total_comments: totalComments,
        source: "meta_graph_api",
      },
      is_client_visible: true,
      created_by: userId,
    })
    .select("id, title")
    .single();

  if (reportError) {
    throw new Error(reportError.message);
  }

  await supabase
    .from("brand_integrations")
    .update({
      status: "connected",
      last_synced_at: new Date().toISOString(),
      last_error: null,
    })
    .eq("id", integration.id);

  return {
    postsSynced: media.length,
    totalLikes,
    totalComments,
    reportId: createdReport?.id ?? null,
  };
}
