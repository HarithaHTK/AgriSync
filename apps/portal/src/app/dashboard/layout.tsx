import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { PORTAL_NAV } from "@/lib/nav";
import { requireBuyer } from "@/lib/session";

/** Buyer portal shell. Pages still call requireBuyer() themselves (memoized). */
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const { user } = await requireBuyer();
  return (
    <AppShell title="AgriSync Portal" user={user} sections={PORTAL_NAV}>
      {children}
    </AppShell>
  );
}
