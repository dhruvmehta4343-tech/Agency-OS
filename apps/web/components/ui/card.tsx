import type { ReactNode } from "react";

interface CardProps {
  children: ReactNode;
  className?: string;
}

export function Card({ children, className = "" }: CardProps) {
  return (
    <div
      className={`rounded-xl border border-border-subtle bg-card shadow-sm ${className}`}
    >
      {children}
    </div>
  );
}
