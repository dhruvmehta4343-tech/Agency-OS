"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bot,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  User,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import type { ChatMessage, ChatPortal } from "@/types/database";
import { AutoResizeTextarea } from "@/components/ui/auto-resize-textarea";

interface ToolCallBadge {
  name?: string;
  ok?: boolean;
  summary?: string;
}

interface RecommendedAction {
  label: string;
  description: string;
  prompt: string;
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

const INTERNAL_RECOMMENDED_ACTIONS: RecommendedAction[] = [
  {
    label: "Review Content Calendar",
    description: "Check scheduled posts and upcoming dates",
    prompt: "What is currently scheduled on our content calendar?",
  },
  {
    label: "Draft New Reel Script",
    description: "Create a biofortified atta script & caption in drafting",
    prompt:
      "Draft a short-form Reel script and caption about Better Nutrition 2X Zinc & Iron atta and save it to drafting",
  },
  {
    label: "Summarize Latest Reports",
    description: "Digest weekly research and analytics metrics",
    prompt: "Summarize the latest weekly research and analytics reports",
  },
  {
    label: "Check Brand Compliance",
    description: "List banned phrases and approved positioning terms",
    prompt: "What compliance claims are banned vs approved for Better Nutrition?",
  },
];

const CLIENT_RECOMMENDED_ACTIONS: RecommendedAction[] = [
  {
    label: "Scripts Ready for Sign-Off",
    description: "See scripts awaiting your approval or feedback",
    prompt: "Which scripts are ready for my review right now?",
  },
  {
    label: "Live Production Status",
    description: "Track shoots, edits, and scheduled publish dates",
    prompt: "Give me an update on our active production progress",
  },
  {
    label: "Summarize Client Reports",
    description: "Recap latest analytics and research findings",
    prompt: "Summarize our latest client-visible analytics and research reports",
  },
  {
    label: "Brand Positioning Overview",
    description: "Review XRF verification & product claims",
    prompt: "Explain our XRF lab-verified biofortification positioning",
  },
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
  const storageKey = `tathouse-session-chat:${mode}:${brand.slug}`;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const endpoint =
    mode === "internal" ? "/api/chat/internal" : "/api/chat/client";
  const recommendedActions =
    mode === "internal"
      ? INTERNAL_RECOMMENDED_ACTIONS
      : CLIENT_RECOMMENDED_ACTIONS;

  // Hydrate strictly from browser sessionStorage (cleared automatically when session ends)
  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as unknown;
        if (Array.isArray(parsed)) {
          setMessages(parsed as ChatMessage[]);
          return;
        }
      }
      setMessages([]);
    } catch {
      setMessages([]);
    }
  }, [storageKey]);

  useEffect(() => {
    try {
      if (messages.length === 0) {
        window.sessionStorage.removeItem(storageKey);
      } else {
        window.sessionStorage.setItem(
          storageKey,
          JSON.stringify(messages.slice(-30)),
        );
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [messages, storageKey]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isSending]);

  function handleResetSession() {
    setMessages([]);
    setError(null);
    try {
      window.sessionStorage.removeItem(storageKey);
    } catch {
      // Ignore
    }
  }

  async function sendMessage(textToSend?: string) {
    const trimmed = (textToSend ?? input).trim();
    if (!trimmed || isSending) return;

    setError(null);
    setIsSending(true);
    if (!textToSend) {
      setInput("");
    }

    const sessionHistory = messages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content }));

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
          sessionHistory,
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
        compact
          ? "h-full border-0 shadow-none"
          : "h-[calc(100vh-12rem)] min-h-[520px] border-slate-200"
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
              mode === "internal"
                ? "bg-slate-900 dark:bg-emerald-950 dark:border dark:border-emerald-700/60 text-emerald-400"
                : "bg-emerald-700 text-white"
            }`}
          >
            <Bot className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 truncate">
              {mode === "internal"
                ? `${brand.name} - TAThouse Co-Pilot`
                : `${brand.name} - Brand Assistant`}
            </h2>
            <p className="text-xs text-slate-500 truncate">
              {mode === "internal"
                ? "Session chat · Read & Write access"
                : "Session chat · Read-Only portal scope"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleResetSession}
              title="Clear session chat and show Recommended Actions"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
            >
              <RotateCcw className="h-3 w-3" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          )}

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

      {/* Transcript / Recommended Actions */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-4 py-4 space-y-4 bg-slate-50/50"
      >
        {messages.length === 0 ? (
          <div className="flex flex-col justify-center py-4 space-y-4 max-w-xl mx-auto">
            <div className="text-center space-y-1.5">
              <div className="inline-flex rounded-full bg-emerald-50 p-2.5 text-emerald-700">
                <Sparkles className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900">
                Recommended Actions
              </h3>
              <p className="text-xs text-slate-500">
                {mode === "internal"
                  ? "Quick session shortcuts to inspect the pipeline, draft compliant scripts, or review reports."
                  : `Session-only assistant for ${brand.name}. Choose a recommended action or ask anything below.`}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {recommendedActions.map((action) => (
                <button
                  key={action.label}
                  type="button"
                  onClick={() => sendMessage(action.prompt)}
                  className="rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-emerald-500 hover:bg-emerald-50/40 transition shadow-xs"
                >
                  <div className="text-xs font-semibold text-slate-900">
                    {action.label}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 leading-snug">
                    {action.description}
                  </div>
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
                      ? "bg-slate-900 dark:bg-emerald-700 text-white"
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
              <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
            </div>
            <span>Gemini is checking brand data…</span>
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
          <AutoResizeTextarea
            minRows={1}
            maxRows={6}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onEnterSubmit={() => {
              void sendMessage();
            }}
            placeholder={
              mode === "internal"
                ? `Message ${brand.name} Co-Pilot...`
                : `Ask about ${brand.name} scripts, status, or reports...`
            }
            disabled={isSending}
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 focus:outline-none disabled:bg-slate-50"
          />
          <button
            type="submit"
            disabled={isSending || !input.trim()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isSending ? (
              <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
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
