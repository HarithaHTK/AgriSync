import type { Metadata } from "next";
import type { ReactNode } from "react";
import "primeicons/primeicons.css";
import "primeflex/primeflex.css";
import "./globals.css";
import { PrimeProvider } from "@/components/prime-provider";

export const metadata: Metadata = {
  title: "AgriSync",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* AgriSync themes (generated into public/ by scripts/copy-themes.mjs); the OS picks light or dark. */}
        <link rel="stylesheet" href="/themes/agrisync-light/theme.css" media="(prefers-color-scheme: light)" />
        <link rel="stylesheet" href="/themes/agrisync-dark/theme.css" media="(prefers-color-scheme: dark)" />
      </head>
      <body>
        <PrimeProvider>{children}</PrimeProvider>
      </body>
    </html>
  );
}
