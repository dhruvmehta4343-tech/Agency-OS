"use client";

import { useState } from "react";
import { MessageSquare } from "lucide-react";
import { BrandChatPanel } from "@/components/brand-chat-panel";
import { SlideOverDrawer } from "@/components/ui/slide-over-drawer";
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
        className={`fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full border px-4 py-3 text-sm font-medium text-white shadow-lg transition-transform hover:scale-[1.02] focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
          mode === "internal"
            ? "border-slate-700 bg-slate-900 hover:bg-slate-800 dark:border-emerald-500/40 dark:bg-slate-800 dark:hover:bg-slate-700"
            : "border-emerald-600 bg-emerald-700 hover:bg-emerald-800"
        }`}
      >
        <MessageSquare className="h-4 w-4" />
        <span>{mode === "internal" ? "Agency AI" : "Ask Assistant"}</span>
      </button>

      <SlideOverDrawer
        open={open}
        onClose={() => setOpen(false)}
        showCloseButton={false}
        size="md"
        className="p-0 border-none"
      >
        <div className="h-full flex flex-col min-h-0">
          <BrandChatPanel
            mode={mode}
            brand={brand}
            compact
            onClose={() => setOpen(false)}
          />
        </div>
      </SlideOverDrawer>
    </>
  );
}
