"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bot,
  CheckCircle2,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
  User,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import type { ChatMessage, ChatPortal } from "@/types/database";

interface ToolCallBadge {
  name?: string;
  ok?: boolean;
  summary?: string;
}

interface BrandChatPanelProps {
  mode: ChatPortal;
  brand: {
    id: string;
    slug: string;
    name: string;
  };
  compact?: boolean;
  onClose?: () => void;
}

const INTERNAL_PROMPTS = [
  "What is on our content calendar right now?",
  "Draft a Hinglish reel about Better Nutrition 2X Zinc & Iron atta and save it to drafting",
  "Summarize the latest weekly research and analytics reports",
  "What compliance phrases are banned for Better Nutrition?",
];

const CLIENT_PROMPTS = [
  "Which scripts are ready for my review?",
  "Give me an update on our production progress",
  "Summarize our latest client-visible analytics report",
  "Explain our XRF lab-verified biofortification positioning",
];

function parseToolCalls(raw: unknown[] | null | undefined): ToolCallBadge[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (entry): entry is ToolCallBadge => Boolean(entry && typeof entry === "object"),
  );
}

export function BrandChatPanel({
  mode,
  brand,
  compact = false,
  onClose,
}: BrandChatPanelProps) {
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const endpoint =
    mode === "internal" ? "/api/chat/internal" : "/api/chat/client";
  const quickPrompts = mode === "internal" ? INTERNAL_PROMPTS : CLIENT_PROMPTS;

  useEffect(() => {
    let active = true;

    async function loadHistory() {
      setIsLoadingHistory(true);
      setError(null);
      try {
        const res = await fetch(
          `${endpoint}?brandSlug=${encodeURIComponent(brand.slug)}`,
          { cache: "no-store" },
        );
        const data = (await res.json().catch(() => null)) as {
          messages?: ChatMessage[];
          error?: string;
        } | null;

        if (!active) return;

        if (!res.ok) {
          setError(data?.error ?? "Unable to load chat history.");
          setMessages([]);
        } else {
          setMessages(data?.messages ?? []);
        }
      } catch {
        if (active) {
          setError("Network error while loading conversation.");
        }
      } finally {
        if (active) {
          setIsLoadingHistory(false);
        }
      }
    }

    loadHistory();
    return () => {
      active = false;
    };
  }, [brand.slug, endpoint]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isSending]);

  async function sendMessage(textToSend?: string) {
    const trimmed = (textToSend ?? input).trim();
    if (!trimmed || isSending) return;

    setError(null);
    setIsSending(true);
    if (!textToSend) {
      setInput("");
    }

    const optimisticId = `optimistic-${Date.now()}`;
    const optimisticUser: ChatMessage = {
      id: optimisticId,
      brand_id: brand.id,
      user_id: null,
      portal: mode,
      role: "user",
      content: trimmed,
      tool_calls: null,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandSlug: brand.slug,
          message: trimmed,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        userMessage?: ChatMessage;
        assistantMessage?: ChatMessage;
        mutated?: boolean;
        error?: string;
      } | null;

      if (!res.ok || !data?.assistantMessage) {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
        if (!textToSend) setInput(trimmed);
        setError(data?.error ?? "Assistant request failed.");
        return;
      }

      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticId),
        data.userMessage ?? optimisticUser,
        data.assistantMessage!,
      ]);

      if (data.mutated) {
        router.refresh();
      }
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      if (!textToSend) setInput(trimmed);
      setError("Network error sending message.");
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div
      className={`flex flex-col rounded-xl border bg-white shadow-sm ${
        compact ? "h-full border-0 shadow-none" : "h-[calc(100vh-12rem)] min-h-[520px] border-slate-200"
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-lg ${
              mode === "internal"
                ? "bg-slate-900 text-emerald-400"
                : "bg-emerald-700 text-white"
            }`}
          >
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {mode === "internal"
                ? `${brand.name} — Agency Co-Pilot`
                : `${brand.name} — Brand Assistant`}
            </h2>
            <p className="text-xs text-slate-500">
              {mode === "internal"
                ? "Read & Write access · Calendar, Brand Brain & Script Drafting"
                : "Scoped Read-Only · Progress, Review Scripts & Visible Reports"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
              mode === "internal"
                ? "bg-slate-100 text-slate-700"
                : "bg-emerald-50 text-emerald-800 border border-emerald-200"
            }`}
          >
            {mode === "internal" ? (
              <>
                <Sparkles className="h-3 w-3" />
                Read + Write
              </>
            ) : (
              <>
                <ShieldCheck className="h-3 w-3" />
                Read-Only
              </>
            )}
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Assistant"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Transcript */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-4 py-4 space-y-4 bg-slate-50/50"
      >
        {isLoadingHistory ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-500 gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading conversation...
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-8 px-2 space-y-4">
            <div className="rounded-full bg-emerald-50 p-3 text-emerald-700">
              <Sparkles className="h-6 w-6" />
            </div>
            <div className="max-w-md space-y-1">
              <h3 className="text-sm font-semibold text-slate-900">
                {mode === "internal"
                  ? "Ask Gemini to manage this brand's pipeline"
                  : `Ask about ${brand.name}'s active content & reports`}
              </h3>
              <p className="text-xs text-slate-500">
                {mode === "internal"
                  ? "Search brand positioning, review weekly reports, draft compliant Hinglish scripts, or add items straight to the calendar."
                  : "Check what scripts await approval, inspect live shoot/edit progress, or summarize client-visible analytics."}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 max-w-lg">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendMessage(prompt)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-left text-xs text-slate-700 hover:border-emerald-400 hover:bg-emerald-50/40 transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === "user";
            const tools = !isUser ? parseToolCalls(msg.tool_calls) : [];
            return (
              <div
                key={msg.id}
                className={`flex gap-2.5 ${isUser ? "justify-end" : "justify-start"}`}
              >
                {!isUser && (
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
                    <Bot className="h-3.5 w-3.5" />
                  </div>
                )}

                <div
                  className={`max-w-[85%] space-y-1.5 rounded-xl px-3.5 py-2.5 text-sm ${
                    isUser
                      ? "bg-slate-900 text-white"
                      : "border border-slate-200 bg-white text-slate-800 shadow-xs"
                  }`}
                >
                  {tools.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pb-1 border-b border-slate-100">
                      {tools.map((tool, index) => (
                        <span
                          key={`${tool.name ?? "tool"}-${index}`}
                          title={tool.summary ?? tool.name}
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            tool.ok === false
                              ? "bg-red-50 text-red-700"
                              : "bg-emerald-50 text-emerald-800"
                          }`}
                        >
                          {tool.ok === false ? (
                            <XCircle className="h-2.5 w-2.5" />
                          ) : (
                            <CheckCircle2 className="h-2.5 w-2.5" />
                          )}
                          <Wrench className="h-2.5 w-2.5 opacity-60" />
                          {tool.name ?? "tool"}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="whitespace-pre-wrap leading-relaxed break-words">
                    {msg.content}
                  </div>
                </div>

                {isUser && (
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-700">
                    <User className="h-3.5 w-3.5" />
                  </div>
                )}
              </div>
            );
          })
        )}

        {isSending && (
          <div className="flex items-center gap-2.5 text-xs text-slate-500">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            </div>
            <span>Gemini is checking brand data...</span>
          </div>
        )}
      </div>

      {/* Error Notice */}
      {error && (
        <div className="border-t border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="font-medium underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage();
        }}
        className="border-t border-slate-200 bg-white p-3"
      >
        <div className="flex items-end gap-2">
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage();
              }
            }}
            placeholder={
              mode === "internal"
                ? `Message ${brand.name} Co-Pilot (Shift+Enter for new line)...`
                : `Ask about ${brand.name} scripts, status, or reports...`
            }
            disabled={isSending}
            className="flex-1 resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none disabled:bg-slate-50"
          />
          <button
            type="submit"
            disabled={isSending || !input.trim()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isSending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">Send</span>
          </button>
        </div>
      </form>
    </div>
  );
}
