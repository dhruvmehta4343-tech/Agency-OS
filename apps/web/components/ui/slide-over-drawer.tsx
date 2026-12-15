"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export interface SlideOverDrawerProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  titleAccessory?: ReactNode;
  side?: "right" | "left";
  size?: "sm" | "md" | "lg" | "xl" | "full";
  children: ReactNode;
  className?: string;
  showCloseButton?: boolean;
}

const SIZE_CLASSES = {
  sm: "sm:max-w-sm",
  md: "sm:max-w-md",
  lg: "sm:max-w-lg",
  xl: "sm:max-w-3xl",
  full: "max-w-full",
};

export function SlideOverDrawer({
  open,
  onClose,
  title,
  description,
  titleAccessory,
  side = "right",
  size = "md",
  children,
  className = "",
  showCloseButton = true,
}: SlideOverDrawerProps) {
  const drawerRef = useRef<HTMLDivElement | null>(null);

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

  return (
    <div
      tabIndex={-1}
      className="fixed inset-0 z-50 overflow-hidden"
      aria-modal="true"
      role="dialog"
    >
      <div
        className="drawer-backdrop fixed inset-0 bg-slate-950/50"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className={`fixed inset-y-0 flex max-w-full ${
          side === "right"
            ? "right-0 sm:pl-10"
            : "left-0 sm:pr-10"
        }`}
      >
        <div
          ref={drawerRef}
          tabIndex={-1}
          className={`flex w-screen flex-col bg-card text-foreground shadow-xl focus:outline-none ${
            SIZE_CLASSES[size]
          } ${side === "right" ? "drawer-panel-right" : "drawer-panel-left"} ${className}`}
        >
          {(title || titleAccessory || showCloseButton) && (
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border-subtle px-4 py-4 sm:px-6">
              <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                {title && (
                  <h2 className="text-base font-semibold text-foreground">
                    {title}
                  </h2>
                )}
                {titleAccessory}
                {description && (
                  <p className="basis-full text-xs text-slate-500">
                    {description}
                  </p>
                )}
              </div>
              {showCloseButton && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close panel"
                  className="shrink-0 rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-info"
                >
                  <X className="h-5 w-5" />
                </button>
              )}
            </div>
          )}

          <div className="flex-1 overflow-y-auto">{children}</div>
        </div>
      </div>
    </div>
  );
}
