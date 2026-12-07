"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  Globe,
  Loader2,
  Lock,
  MailPlus,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { TAThouseLogo } from "@/components/tathouse-logo";
import type { BrandInvite, UserRole } from "@/types/database";

interface ShareMember {
  id: string;
  email: string | null;
  full_name: string | null;
  role: UserRole;
  brand_id: string | null;
}

interface ShareBrandModalProps {
  open: boolean;
  onClose: () => void;
  brand: {
    slug: string;
    name: string;
    link_access_mode?: "restricted" | "anyone_with_link";
  };
  callerRole: UserRole;
}

export function ShareBrandModal({
  open,
  onClose,
  brand,
  callerRole,
}: ShareBrandModalProps) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<UserRole>("client");
  const [notifyByEmail, setNotifyByEmail] = useState(true);
  const [accessMode, setAccessMode] = useState<"restricted" | "anyone_with_link">(
    brand.link_access_mode ?? "restricted",
  );
  const [invites, setInvites] = useState<BrandInvite[]>([]);
  const [members, setMembers] = useState<ShareMember[]>([]);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/b/${brand.slug}`
      : `/b/${brand.slug}`;

  const loadShareState = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/brands/${encodeURIComponent(brand.slug)}/share`,
        { cache: "no-store" },
      );
      const data = (await res.json().catch(() => null)) as {
        brand?: { link_access_mode?: "restricted" | "anyone_with_link" };
        invites?: BrandInvite[];
        members?: ShareMember[];
        error?: string;
      } | null;
      if (!res.ok) {
        setError(data?.error ?? "Unable to load sharing settings.");
        return;
      }
      setInvites(data?.invites ?? []);
      setMembers(data?.members ?? []);
      if (data?.brand?.link_access_mode) {
        setAccessMode(data.brand.link_access_mode);
      }
    } catch {
      setError("Network error loading sharing settings.");
    } finally {
      setLoading(false);
    }
  }, [brand.slug]);

  useEffect(() => {
    if (open) {
      setNotice(null);
      setError(null);
      void loadShareState();
    }
  }, [open, loadShareState]);

  if (!open) return null;

  async function handleInvite() {
    if (!email.trim()) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/brands/${encodeURIComponent(brand.slug)}/share`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email.trim(),
            role,
            notifyByEmail,
          }),
        },
      );
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        emailSent?: boolean;
      } | null;
      if (!res.ok) {
        setError(data?.error ?? "Failed to share brand.");
        return;
      }
      setEmail("");
      setNotice(
        data?.emailSent
          ? "Access saved and invite email dispatched via Gmail."
          : "Access saved! Share the link below so they can sign in.",
      );
      await loadShareState();
    } catch {
      setError("Network error saving share invite.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleAccessMode(
    nextMode: "restricted" | "anyone_with_link",
  ) {
    setAccessMode(nextMode);
    setError(null);
    const res = await fetch(
      `/api/brands/${encodeURIComponent(brand.slug)}/share`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ link_access_mode: nextMode }),
      },
    );
    if (!res.ok) {
      setError("Failed updating general link access mode.");
    }
  }

  async function handleRemoveInvite(inviteId: string) {
    setError(null);
    const res = await fetch(
      `/api/brands/${encodeURIComponent(brand.slug)}/share?inviteId=${encodeURIComponent(inviteId)}`,
      { method: "DELETE" },
    );
    if (res.ok) {
      setInvites((prev) => prev.filter((inv) => inv.id !== inviteId));
    }
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy to clipboard.");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-5 py-4 gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <TAThouseLogo variant="adaptive" size="sm" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                Share &ldquo;{brand.name}&rdquo;
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Invite clients or teammates via Gmail and manage workspace link access
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200">
              {notice}
            </div>
          )}

          {/* Add people */}
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Add people by Gmail or email
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@gmail.com"
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200"
              >
                <option value="client">External User (Client)</option>
                <option value="agency_member">Internal User (Member)</option>
                {callerRole === "agency_admin" && (
                  <option value="agency_admin">Internal Admin</option>
                )}
              </select>
              <button
                type="button"
                disabled={saving || !email.trim()}
                onClick={handleInvite}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 shrink-0"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <UserPlus className="h-3.5 w-3.5" />
                )}
                Share
              </button>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={notifyByEmail}
                onChange={(e) => setNotifyByEmail(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600"
              />
              <MailPlus className="h-3.5 w-3.5 text-slate-400" />
              Send notification email with brand link (when Gmail Workspace is connected)
            </label>
          </div>

          {/* People with access */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              People with access
            </p>
            {loading ? (
              <div className="py-4 text-center text-xs text-slate-400">
                Loading access list...
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                {members.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {m.full_name || m.email || "User"}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {m.email}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      {m.role === "agency_admin"
                        ? "Admin"
                        : m.role === "agency_member"
                          ? "Internal"
                          : "Client"}
                    </span>
                  </div>
                ))}

                {invites.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs bg-slate-50/50 dark:bg-slate-950/30"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {inv.email}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {inv.accepted_at ? "Invite accepted" : "Invited • pending sign-in"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                        {inv.assigned_role === "agency_admin"
                          ? "Admin"
                          : inv.assigned_role === "agency_member"
                            ? "Internal"
                            : "Client"}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleRemoveInvite(inv.id)}
                        title="Revoke invite"
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* General Access */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                {accessMode === "restricted" ? (
                  <Lock className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                ) : (
                  <Globe className="h-4 w-4 text-emerald-600" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  General link access
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {accessMode === "restricted"
                    ? "Only invited Gmail users can open this brand link"
                    : "Anyone with this link can sign in as External Client"}
                </p>
              </div>
            </div>
            <select
              value={accessMode}
              onChange={(e) =>
                void handleToggleAccessMode(
                  e.target.value as "restricted" | "anyone_with_link",
                )
              }
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 shrink-0"
            >
              <option value="restricted">Restricted</option>
              <option value="anyone_with_link">Anyone with link</option>
            </select>
          </div>
        </div>

        <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-5 py-3.5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600 px-4 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? "Link Copied!" : "Copy brand link"}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-slate-900 dark:bg-emerald-600 px-5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-emerald-500"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
