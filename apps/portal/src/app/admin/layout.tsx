import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { ADMIN_NAV } from "@/lib/nav";
import { requireAdmin } from "@/lib/session";

/** Admin portal shell. Each page still calls requireAdmin() itself (memoized, so no extra request). */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const { user } = await requireAdmin();
  return (
    <AppShell title="AgriSync Admin" user={user} sections={ADMIN_NAV}>
      {children}
    </AppShell>
  );
}
