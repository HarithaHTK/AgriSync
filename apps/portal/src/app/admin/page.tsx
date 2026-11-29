import type { Metadata } from "next";
import { Message } from "primereact/message";
import { UsersTable } from "@/components/users-table";
import { backendFetch, requireAdmin } from "@/lib/session";
import type { User } from "@/lib/types";

export const metadata: Metadata = { title: "Users · AgriSync Admin" };

/** Admin portal: ADMIN only (checked here and by the backend's /api/admin/* guard). */
export default async function AdminUsersPage() {
  const { user } = await requireAdmin();
  const res = await backendFetch("/api/admin/users");
  const users: User[] = res.ok ? await res.json() : [];

  return (
    <>
      <h1 className="text-3xl mt-0 mb-4">Users ({users.length})</h1>
      {!res.ok && (
        <Message
          severity="error"
          text={`Could not load users (HTTP ${res.status}).`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <UsersTable users={users} currentUserId={user.id} />
    </>
  );
}
