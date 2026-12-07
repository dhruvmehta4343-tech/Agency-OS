import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ThemeProvider } from "@/components/theme-provider";
import type { ThemeMode } from "@/types/database";
import "./globals.css";

export const metadata: Metadata = {
  title: "TAThouse — Multi-Tenant Creative Operations",
  description:
    "Automated social media workflow, script review, and analytics platform for Better Nutrition and TAThouse partner brands.",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    shortcut: "/icon.svg",
    apple: "/logos/tathouse-badge.svg",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const rawTheme = cookieStore.get("tathouse_theme")?.value;
  const initialTheme: ThemeMode =
    rawTheme === "dark" || rawTheme === "system" || rawTheme === "light"
      ? rawTheme
      : "light";

  return (
    <html
      lang="en"
      className={
        initialTheme === "dark"
          ? "h-full antialiased dark"
          : "h-full antialiased"
      }
      suppressHydrationWarning
    >
      <body className="min-h-full bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 font-sans transition-colors">
        <ThemeProvider initialTheme={initialTheme}>{children}</ThemeProvider>
      </body>
    </html>
  );
}
