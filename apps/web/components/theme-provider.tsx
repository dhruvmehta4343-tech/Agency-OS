"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { ThemeMode } from "@/types/database";

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: "light" | "dark";
  setTheme: (next: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  resolvedTheme: "light",
  setTheme: () => {},
});

function computeResolvedTheme(mode: ThemeMode): "light" | "dark" {
  if (mode === "dark") return "dark";
  if (mode === "light") return "light";
  if (typeof window !== "undefined") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return "light";
}

function applyThemeToDocument(mode: ThemeMode) {
  if (typeof document === "undefined") return;
  const resolved = computeResolvedTheme(mode);
  const root = document.documentElement;
  if (resolved === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
  document.cookie = `tathouse_theme=${encodeURIComponent(mode)}; Path=/; Max-Age=31536000; SameSite=Lax`;
  try {
    window.localStorage.setItem("tathouse_theme", mode);
  } catch {
    // Ignore storage quota errors
  }
}

export function ThemeProvider({
  initialTheme = "light",
  children,
}: {
  initialTheme?: ThemeMode;
  children: ReactNode;
}) {
  const [theme, setThemeState] = useState<ThemeMode>(initialTheme);
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">(
    initialTheme === "dark" ? "dark" : "light",
  );

  useEffect(() => {
    let activeMode = initialTheme;
    try {
      const saved = window.localStorage.getItem("tathouse_theme");
      if (saved === "light" || saved === "dark" || saved === "system") {
        activeMode = saved;
      }
    } catch {
      // Ignore
    }
    setThemeState(activeMode);
    setResolvedTheme(computeResolvedTheme(activeMode));
    applyThemeToDocument(activeMode);

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => {
      setThemeState((current) => {
        if (current === "system") {
          setResolvedTheme(media.matches ? "dark" : "light");
          applyThemeToDocument("system");
        }
        return current;
      });
    };
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [initialTheme]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    setResolvedTheme(computeResolvedTheme(next));
    applyThemeToDocument(next);
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
