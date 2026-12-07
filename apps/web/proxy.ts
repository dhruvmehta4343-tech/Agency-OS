import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

const RESERVED_TOP_ROUTES = new Set([
  "api",
  "auth",
  "b",
  "home",
  "login",
  "portal",
  "settings",
  "_next",
  "favicon.ico",
]);

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN?.trim().toLowerCase();
  const hostHeader =
    request.headers.get("host")?.split(":")[0].toLowerCase() ?? "";

  // Optional custom-domain wildcard subdomain routing: e.g. better-nutrition.tathouse.in -> /b/better-nutrition
  if (rootDomain && hostHeader.endsWith(`.${rootDomain}`) && pathname === "/") {
    const subSlug = hostHeader.slice(0, -(rootDomain.length + 1));
    if (subSlug && subSlug !== "www" && subSlug !== "app") {
      const url = request.nextUrl.clone();
      url.pathname = `/b/${subSlug}`;
      return NextResponse.rewrite(url);
    }
  }

  const response = await updateSession(request);

  // Remember active internal brand workspace in browser cookie for instant resume on open/refresh
  const segments = pathname.split("/").filter(Boolean);
  const firstSegment = segments[0];

  if (
    firstSegment &&
    !RESERVED_TOP_ROUTES.has(firstSegment) &&
    segments.length >= 2 &&
    [
      "tracker",
      "calendar",
      "library",
      "reports",
      "integrations",
      "settings",
      "assistant",
    ].includes(segments[1])
  ) {
    response.cookies.set("tathouse_last_brand", firstSegment, {
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
      sameSite: "lax",
    });
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - image extensions
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
