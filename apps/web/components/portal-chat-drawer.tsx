"use client";

import { useState } from "react";
import { MessageSquare } from "lucide-react";
import { BrandChatPanel } from "@/components/brand-chat-panel";
import type { ChatPortal } from "@/types/database";

interface PortalChatDrawerProps {
  mode: ChatPortal;
  brand: {
    id: string;
    slug: string;
    name: string;
  };
}

export function PortalChatDrawer({ mode, brand }: PortalChatDrawerProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full border px-4 py-3 text-sm font-medium text-white shadow-lg transition-transform hover:scale-[1.02] ${
          mode === "internal"
            ? "border-slate-700 bg-slate-900 hover:bg-slate-800 dark:border-emerald-500/40 dark:bg-slate-800 dark:hover:bg-slate-700"
            : "border-emerald-600 bg-emerald-700 hover:bg-emerald-800"
        }`}
      >
        <MessageSquare className="h-4 w-4" />
        <span>{mode === "internal" ? "Agency AI" : "Ask Assistant"}</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30 backdrop-blur-[1px]">
          <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl border-l border-slate-200">
            <div className="flex-1 min-h-0">
              <BrandChatPanel
                mode={mode}
                brand={brand}
                compact
                onClose={() => setOpen(false)}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
