"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, Globe, Loader2, Lock, User } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface LoginFormProps {
  isConfigured: boolean;
  nextPath?: string;
  isInternalMode?: boolean;
  brandSlug?: string;
}

export function LoginForm({
  isConfigured,
  nextPath,
  isInternalMode = false,
  brandSlug,
}: LoginFormProps) {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  async function handleGoogleLogin() {
    if (!isConfigured) {
      setError("Configure Supabase environment variables first.");
      return;
    }

    setError(null);
    setIsGoogleLoading(true);
    try {
      const supabase = createClient();
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      if (nextPath && nextPath.startsWith("/")) {
        callbackUrl.searchParams.set("next", nextPath);
      }
      if (brandSlug) {
        callbackUrl.searchParams.set("brand", brandSlug);
      }

      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl.toString(),
        },
      });
      if (oauthError) {
        setError(oauthError.message);
        setIsGoogleLoading(false);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not start Google login.",
      );
      setIsGoogleLoading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isConfigured) {
      setError("Configure Supabase environment variables first.");
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/internal-beta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          nextPath,
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        redirectTo?: string;
        error?: string;
      } | null;

      if (!response.ok || !payload?.redirectTo) {
        setError(payload?.error ?? "Invalid username/email or password.");
        setIsSubmitting(false);
        return;
      }

      window.location.assign(payload.redirectTo);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to sign in right now.",
      );
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div>
        <label
          htmlFor="identifier"
          className="block text-xs font-medium text-slate-300 mb-1.5"
        >
          {isInternalMode ? "Username or Work Email" : "Username or Email"}
        </label>
        <div className="relative">
          <User className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            id="identifier"
            type="text"
            required
            autoComplete="username"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="you@tathouse.co"
            className="w-full rounded-lg border border-slate-700 bg-slate-950/70 pl-9 pr-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none focus:ring-1 focus:ring-emerald-400"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="password"
          className="block text-xs font-medium text-slate-300 mb-1.5"
        >
          Password
        </label>
        <div className="relative">
          <Lock className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            id="password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full rounded-lg border border-slate-700 bg-slate-950/70 pl-9 pr-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none focus:ring-1 focus:ring-emerald-400"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={isSubmitting || isGoogleLoading || !isConfigured}
        className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed transition"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Signing in...
          </>
        ) : (
          <>
            {isInternalMode
              ? "Sign in to Internal Workspace"
              : "Sign in to TAThouse"}
            <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>

      <div className="relative py-1">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-slate-800" />
        </div>
        <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
          <span className="bg-slate-900 px-2 text-slate-500">or</span>
        </div>
      </div>

      <button
        type="button"
        disabled={isSubmitting || isGoogleLoading || !isConfigured}
        onClick={handleGoogleLogin}
        className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-950/60 px-4 py-2.5 text-sm font-medium text-slate-100 hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition"
      >
        {isGoogleLoading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Globe className="h-4 w-4 text-emerald-400" />
        )}
        Continue with Google
      </button>
    </form>
  );
}
