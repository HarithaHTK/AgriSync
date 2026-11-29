import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { SELLER_NAV } from "@/lib/nav";
import { requireSeller } from "@/lib/session";

/** Seller portal shell. Pages still call requireSeller() themselves (memoized). */
export default async function SellerLayout({ children }: { children: ReactNode }) {
  const { user } = await requireSeller();
  return (
    <AppShell title="AgriSync Seller" user={user} sections={SELLER_NAV}>
      {children}
    </AppShell>
  );
}
