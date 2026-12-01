import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { SUPPLIER_NAV } from "@/lib/nav";
import { requireSupplier } from "@/lib/session";

/** Supplier portal shell. Pages still call requireSupplier() themselves (memoized). */
export default async function SupplierLayout({ children }: { children: ReactNode }) {
  const { user } = await requireSupplier();
  return (
    <AppShell title="AgriSync Supplier" user={user} sections={SUPPLIER_NAV}>
      {children}
    </AppShell>
  );
}
