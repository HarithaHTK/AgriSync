import type { Metadata } from "next";
import type { ReactNode } from "react";
import "primeicons/primeicons.css";
import "primeflex/primeflex.css";
import "./globals.css";
import { PrimeProvider } from "@/components/prime-provider";
import { THEME_BOOTSTRAP } from "@/lib/theme-script";

export const metadata: Metadata = {
  title: "AgriSync",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // data-theme / color-scheme are set by THEME_BOOTSTRAP before React hydrates.
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* AgriSync themes (generated into public/ by scripts/copy-themes.mjs). The media queries are the
            no-JS fallback (follow the OS); THEME_BOOTSTRAP below switches them to the saved choice. */}
        <link
          id="theme-light"
          rel="stylesheet"
          href="/themes/agrisync-light/theme.css"
          media="(prefers-color-scheme: light)"
          suppressHydrationWarning
        />
        <link
          id="theme-dark"
          rel="stylesheet"
          href="/themes/agrisync-dark/theme.css"
          media="(prefers-color-scheme: dark)"
          suppressHydrationWarning
        />
        {/* Runs during HTML parsing, before first paint: no flash of the wrong theme. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} />
      </head>
      <body>
        <PrimeProvider>{children}</PrimeProvider>
      </body>
    </html>
  );
}
