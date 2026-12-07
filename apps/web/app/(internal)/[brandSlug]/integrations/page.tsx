import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

interface LegacyIntegrationsRedirectProps {
  params: Promise<{ brandSlug: string }>;
  searchParams: Promise<{ connected?: string; error?: string }>;
}

export default async function LegacyIntegrationsPage({
  params,
  searchParams,
}: LegacyIntegrationsRedirectProps) {
  const { brandSlug } = await params;
  const { connected, error } = await searchParams;

  const qs = new URLSearchParams({ tab: "integrations" });
  if (connected) qs.set("connected", connected);
  if (error) qs.set("error", error);

  redirect(`/${brandSlug}/settings?${qs.toString()}`);
}
