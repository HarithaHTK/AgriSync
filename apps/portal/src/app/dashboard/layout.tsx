import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { PORTAL_NAV } from "@/lib/nav";
import { requireUser } from "@/lib/session";

/** Buyer/seller portal shell. Pages still call requireUser() themselves (memoized). */
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const { user } = await requireUser();
  return (
    <AppShell title="AgriSync Portal" user={user} sections={PORTAL_NAV}>
      {children}
    </AppShell>
  );
}
