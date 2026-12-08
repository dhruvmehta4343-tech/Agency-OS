import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getAllBrandsCached, parseUserPreferences } from "@/lib/settings";
import { getDefaultBrandSlug, getSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { UserPreferences } from "@/types/database";

const RATE_WINDOW_MS = 5 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 10;
const failedLoginAttempts = new Map<string, number[]>();

function getClientIp(request: NextRequest): string {
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return "unknown";
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (failedLoginAttempts.get(ip) ?? []).filter(
    (t) => now - t < RATE_WINDOW_MS,
  );
  failedLoginAttempts.set(ip, recent);
  return recent.length >= MAX_FAILED_ATTEMPTS;
}

function recordFailedAttempt(ip: string) {
  const now = Date.now();
  const recent = (failedLoginAttempts.get(ip) ?? []).filter(
    (t) => now - t < RATE_WINDOW_MS,
  );
  recent.push(now);
  failedLoginAttempts.set(ip, recent);
}

function safeEqualString(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export async function POST(request: NextRequest) {
  const { isConfigured } = getSupabaseEnv();
  if (!isConfigured) {
    return NextResponse.json(
      { error: "Supabase environment variables are not configured." },
      { status: 503 },
    );
  }

  const clientIp = getClientIp(request);
  if (isRateLimited(clientIp)) {
    return NextResponse.json(
      { error: "Too many failed sign-in attempts. Please wait 5 minutes." },
      { status: 429 },
    );
  }

  const body = (await request.json().catch(() => null)) as {
    identifier?: string;
    password?: string;
    nextPath?: string;
  } | null;

  const identifier = body?.identifier?.trim() ?? "";
  const password = body?.password ?? "";

  if (!identifier || !password) {
    return NextResponse.json(
      { error: "Username/email and password are required." },
      { status: 400 },
    );
  }

  const betaUser = process.env.BETA_INTERNAL_USER?.trim() || "1234";
  const betaPass = process.env.BETA_INTERNAL_PASS?.trim() || "1234";
  const betaInternalEmail = process.env.BETA_INTERNAL_EMAIL?.trim();
  const betaInternalPassword = process.env.BETA_INTERNAL_PASSWORD?.trim();
  const betaEnabled = process.env.BETA_INTERNAL_DISABLED !== "true";

  const isBetaShortcut =
    betaEnabled &&
    Boolean(betaInternalEmail && betaInternalPassword) &&
    safeEqualString(identifier, betaUser) &&
    safeEqualString(password, betaPass);

  const authEmail = isBetaShortcut ? betaInternalEmail! : identifier;
  const authPassword = isBetaShortcut ? betaInternalPassword! : password;

  const supabase = await createClient();
  const { data, error: signInError } = await supabase.auth.signInWithPassword({
    email: authEmail,
    password: authPassword,
  });

  if (signInError || !data.user) {
    recordFailedAttempt(clientIp);
    return NextResponse.json(
      { error: signInError?.message ?? "Invalid credentials." },
      { status: 401 },
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, brand_id, preferences")
    .eq("id", data.user.id)
    .maybeSingle<{
      role: string;
      brand_id: string | null;
      preferences?: Partial<UserPreferences>;
    }>();

  if (!profile) {
    return NextResponse.json({
      redirectTo: "/login?error=missing_profile",
    });
  }

  const defaultSlug = getDefaultBrandSlug();
  const prefs = parseUserPreferences(profile.preferences);

  if (profile.role === "agency_admin" || profile.role === "agency_member") {
    const requestedNext = body?.nextPath?.trim();
    let destination = "/home";

    if (
      requestedNext &&
      requestedNext.startsWith("/") &&
      !requestedNext.startsWith("/login") &&
      !requestedNext.startsWith("/b/")
    ) {
      destination = requestedNext;
    } else if (prefs.default_landing === "resume_last") {
      const lastSlug = request.cookies.get("tathouse_last_brand")?.value;
      if (lastSlug) {
        const brands = await getAllBrandsCached();
        if (brands.some((b) => b.slug === lastSlug)) {
          destination = `/${lastSlug}/tracker`;
        }
      }
    }

    const res = NextResponse.json({ redirectTo: destination });
    res.cookies.set("tathouse_theme", prefs.theme, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
    return res;
  }

  if (profile.role === "client" && profile.brand_id) {
    const { data: brand } = await supabase
      .from("brands")
      .select("slug")
      .eq("id", profile.brand_id)
      .maybeSingle<{ slug: string }>();

    const res = NextResponse.json({
      redirectTo: `/portal/${brand?.slug ?? defaultSlug}/scripts`,
    });
    res.cookies.set("tathouse_theme", prefs.theme, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
    return res;
  }

  return NextResponse.json({ redirectTo: `/portal/${defaultSlug}/scripts` });
}
