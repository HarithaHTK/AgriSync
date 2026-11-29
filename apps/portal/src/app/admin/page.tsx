import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { HealthDashboard } from "@/components/health-dashboard";
import { UsersTable } from "@/components/users-table";
import { backendFetch, requireAdmin } from "@/lib/session";
import type { User } from "@/lib/types";

export const metadata: Metadata = { title: "Admin · AgriSync" };

/** Admin portal: ADMIN only (checked here and by the backend's /api/admin/* guard). */
export default async function AdminPage() {
  const { user } = await requireAdmin();
  const res = await backendFetch("/api/admin/users");
  const users: User[] = res.ok ? await res.json() : [];

  return (
    <>
      <AppHeader title="AgriSync Admin" user={user} />
      <main>
        <h1>Admin portal</h1>

        <section className="section">
          <h2>Users ({users.length})</h2>
          {!res.ok && <p className="error">Could not load users (HTTP {res.status}).</p>}
          <UsersTable users={users} currentUserId={user.id} />
        </section>

        <HealthDashboard />
      </main>
    </>
  );
}
