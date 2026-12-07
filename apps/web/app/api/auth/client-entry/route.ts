import { NextResponse, type NextRequest } from "next/server";
import { getDefaultBrandSlug, getSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

function buildSameOriginUrl(request: NextRequest, pathAndQuery: string) {
  const url = request.nextUrl.clone();
  const [pathname, search = ""] = pathAndQuery.split("?");
  url.pathname = pathname || "/";
  url.search = search ? `?${search}` : "";
  return url;
}

export async function GET(request: NextRequest) {
  const defaultSlug = getDefaultBrandSlug();
  const fallbackDest = `/portal/${defaultSlug}/scripts`;
  const requestedNext = request.nextUrl.searchParams.get("next") ?? "";
  const safeDest = requestedNext.startsWith("/portal/")
    ? requestedNext
    : fallbackDest;

  const { isConfigured } = getSupabaseEnv();
  const betaEmail = process.env.BETA_CLIENT_EMAIL?.trim();
  const betaPassword = process.env.BETA_CLIENT_PASSWORD?.trim();

  if (!isConfigured || !betaEmail || !betaPassword) {
    return NextResponse.redirect(buildSameOriginUrl(request, "/login"));
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      const { error } = await supabase.auth.signInWithPassword({
        email: betaEmail,
        password: betaPassword,
      });

      if (error) {
        return NextResponse.redirect(
          buildSameOriginUrl(
            request,
            `/login?error=${encodeURIComponent(error.message)}`,
          ),
        );
      }
    }

    return NextResponse.redirect(buildSameOriginUrl(request, safeDest));
  } catch {
    return NextResponse.redirect(buildSameOriginUrl(request, "/login"));
  }
}
