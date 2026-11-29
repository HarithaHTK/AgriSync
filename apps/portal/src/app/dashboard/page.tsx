import type { Metadata } from "next";
import { Card } from "primereact/card";
import { AppHeader } from "@/components/app-header";
import { DetailList } from "@/components/detail-list";
import { requireUser } from "@/lib/session";
import { ROLE_LABELS } from "@/lib/types";

export const metadata: Metadata = { title: "Dashboard · AgriSync" };

/** Portal dashboard for buyers and sellers. Admins are redirected to /admin. */
export default async function DashboardPage() {
  const { user } = await requireUser();

  return (
    <>
      <AppHeader title="AgriSync Portal" user={user} />
      <main>
        <h1 className="text-3xl mt-0 mb-4">Welcome, {user.firstName}</h1>
        <Card title="Your account" style={{ maxWidth: 520 }}>
          <DetailList
            items={[
              { label: "Name", value: `${user.firstName} ${user.lastName}` },
              { label: "Account type", value: ROLE_LABELS[user.role] },
              { label: "Email", value: user.email },
              { label: "Member since", value: new Date(user.createdAt).toLocaleDateString() },
            ]}
          />
        </Card>
      </main>
    </>
  );
}
