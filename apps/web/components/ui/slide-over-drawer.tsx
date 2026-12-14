"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export interface SlideOverDrawerProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  side?: "right" | "left";
  size?: "sm" | "md" | "lg" | "xl" | "full";
  children: ReactNode;
  className?: string;
  showCloseButton?: boolean;
}

const SIZE_CLASSES = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-2xl",
  full: "max-w-full",
};

const DRAWER_KEYFRAMES = `
@keyframes drawer-backdrop-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes drawer-panel-in-right { from { transform: translateX(100%); } to { transform: translateX(0); } }
@keyframes drawer-panel-in-left { from { transform: translateX(-100%); } to { transform: translateX(0); } }
`;

export function SlideOverDrawer({
  open,
  onClose,
  title,
  description,
  side = "right",
  size = "md",
  children,
  className = "",
  showCloseButton = true,
}: SlideOverDrawerProps) {
  const drawerRef = useRef<HTMLDivElement | null>(null);

  // Handle Escape key and body scroll lock
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    // Focus initial element inside drawer if present
    const timer = setTimeout(() => {
      drawerRef.current?.focus();
    }, 50);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      clearTimeout(timer);
    };
  }, [open, onClose]);

  if (!open) return null;

  const panelAnimation =
    side === "right"
      ? "drawer-panel-in-right"
      : "drawer-panel-in-left";

  return (
    <div
      tabIndex={-1}
      className="fixed inset-0 z-50 overflow-hidden"
      aria-modal="true"
      role="dialog"
    >
      <style>{DRAWER_KEYFRAMES}</style>

      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
        style={{ animation: "drawer-backdrop-in 200ms ease-out" }}
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className={`fixed inset-y-0 ${
          side === "right" ? "right-0" : "left-0"
        } flex max-w-full ${side === "right" ? "pl-10" : "pr-10"}`}
      >
        <div
          ref={drawerRef}
          tabIndex={-1}
          className={`w-screen ${
            SIZE_CLASSES[size]
          } flex flex-col bg-white dark:bg-slate-900 shadow-2xl border-l dark:border-slate-800 ${className}`}
          style={{
            animation: `${panelAnimation} 250ms cubic-bezier(0.16, 1, 0.3, 1)`,
          }}
        >
          {/* Header */}
          {(title || showCloseButton) && (
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4 shrink-0">
              <div>
                {title && (
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {title}
                  </h2>
                )}
                {description && (
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {description}
                  </p>
                )}
              </div>
              {showCloseButton && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close panel"
                  className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition"
                >
                  <X className="h-5 w-5" />
                </button>
              )}
            </div>
          )}

          {/* Drawer Content */}
          <div className="flex-1 overflow-y-auto">{children}</div>
        </div>
      </div>
    </div>
  );
}
