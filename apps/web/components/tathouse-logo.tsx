import React from "react";

export type TAThouseLogoVariant = "badge" | "purple" | "mono" | "adaptive";
export type TAThouseLogoSize = "xs" | "sm" | "md" | "lg";

interface TAThouseLogoProps {
  variant?: TAThouseLogoVariant;
  size?: TAThouseLogoSize;
  className?: string;
  alt?: string;
}

const SIZE_CLASSES: Record<TAThouseLogoSize, string> = {
  xs: "h-5 w-5 sm:h-6 sm:w-6",
  sm: "h-6 w-6 sm:h-7 sm:w-7",
  md: "h-8 w-8 sm:h-9 sm:w-9",
  lg: "h-10 w-10 sm:h-12 sm:w-12",
};

const BADGE_RADIUS: Record<TAThouseLogoSize, string> = {
  xs: "rounded-md",
  sm: "rounded-lg",
  md: "rounded-lg sm:rounded-xl",
  lg: "rounded-xl sm:rounded-2xl",
};

export function TAThouseLogo({
  variant = "badge",
  size = "md",
  className = "",
  alt = "TAThouse",
}: TAThouseLogoProps) {
  const sizeClass = SIZE_CLASSES[size];

  if (variant === "badge") {
    return (
      <span
        className={`inline-flex shrink-0 aspect-square overflow-hidden bg-[#fcce16] ring-1 ring-black/10 dark:ring-white/15 shadow-xs ${BADGE_RADIUS[size]} ${sizeClass} ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logos/tathouse-badge.svg"
          alt={alt}
          className="h-full w-full object-cover"
        />
      </span>
    );
  }

  if (variant === "purple") {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src="/logos/tathouse-purple.svg"
        alt={alt}
        className={`shrink-0 aspect-square object-contain ${sizeClass} ${className}`}
      />
    );
  }

  if (variant === "mono") {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src="/logos/tathouse-mono.svg"
        alt={alt}
        className={`shrink-0 aspect-square object-contain dark:invert ${sizeClass} ${className}`}
      />
    );
  }

  // Adaptive: deep purple on light surfaces, crisp white mono on dark surfaces
  return (
    <span className={`inline-flex shrink-0 aspect-square ${sizeClass} ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logos/tathouse-purple.svg"
        alt={alt}
        className="h-full w-full object-contain dark:hidden"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logos/tathouse-mono.svg"
        alt={alt}
        className="hidden h-full w-full object-contain dark:block dark:invert"
      />
    </span>
  );
}
