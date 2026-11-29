import type { Metadata } from "next";
import { Message } from "primereact/message";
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
        <h1 className="text-3xl mt-0 mb-4">Admin portal</h1>

        <section className="mb-5">
          <h2 className="text-xl mt-0 mb-3">Users ({users.length})</h2>
          {!res.ok && (
            <Message
              severity="error"
              text={`Could not load users (HTTP ${res.status}).`}
              className="w-full justify-content-start mb-3"
            />
          )}
          <UsersTable users={users} currentUserId={user.id} />
        </section>

        <HealthDashboard />
      </main>
    </>
  );
}
