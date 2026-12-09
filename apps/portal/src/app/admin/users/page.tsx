import type { Metadata } from "next";
import { Message } from "primereact/message";
import { Tag } from "primereact/tag";
import { InvitesTable, InviteUserButton } from "@/components/invites-table";
import { PageHeader } from "@/components/page-header";
import { AdminUsersTabs } from "@/components/admin-users-tabs";
import { SectionCard } from "@/components/section-card";
import { backendFetch, requireAdmin } from "@/lib/session";
import type { AccountInvite, AdminPlaceholder, AdminUser } from "@/lib/types";

export const metadata: Metadata = { title: "Users · AgriSync Admin" };

/** Admin portal: ADMIN only (checked here and by the backend's /api/admin/* guard). */
export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const { user } = await requireAdmin();
  const { tab } = await searchParams;
  const [usersRes, invitesRes, placeholdersRes] = await Promise.all([
    backendFetch("/api/admin/users"),
    backendFetch("/api/admin/invites"),
    backendFetch("/api/admin/placeholders"),
  ]);
  const users: AdminUser[] = usersRes.ok ? await usersRes.json() : [];
  const invites: AccountInvite[] = invitesRes.ok ? await invitesRes.json() : [];
  const placeholders: AdminPlaceholder[] = placeholdersRes.ok ? await placeholdersRes.json() : [];
  const suspended = users.filter((u) => u.suspendedAt).length;

  return (
    <>
      <PageHeader title="Users" subtitle="Manage, suspend and invite accounts" actions={<InviteUserButton />} />
      {!usersRes.ok && (
        <Message
          severity="error"
          text={`Could not load users (HTTP ${usersRes.status}).`}
          className="w-full justify-content-start mb-3"
        />
      )}
      {!placeholdersRes.ok && (
        <Message
          severity="error"
          text={`Could not load placeholders (HTTP ${placeholdersRes.status}).`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <SectionCard
        title="People"
        actions={
          <span className="flex gap-2">
            {suspended > 0 && <Tag value={`${suspended} suspended`} severity="danger" />}
            <Tag value={String(users.length)} severity="secondary" />
          </span>
        }
        flush
      >
        <AdminUsersTabs users={users} placeholders={placeholders} currentUserId={user.id} tab={typeof tab === "string" ? tab : undefined} />
      </SectionCard>

      <div className="mt-4">
        {!invitesRes.ok && (
          <Message
            severity="error"
            text={`Could not load invites (HTTP ${invitesRes.status}).`}
            className="w-full justify-content-start mb-3"
          />
        )}
        <SectionCard title="Pending invites" actions={<Tag value={String(invites.length)} severity="secondary" />} flush>
          <InvitesTable invites={invites} />
        </SectionCard>
      </div>
    </>
  );
}
