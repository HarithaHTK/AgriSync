import type { Metadata } from "next";
import { DetailList } from "@/components/detail-list";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { requireBuyer } from "@/lib/session";
import { ROLE_LABELS } from "@/lib/types";

export const metadata: Metadata = { title: "Dashboard · AgriSync" };

/** Buyer dashboard. Admins and sellers are redirected to their own portals. */
export default async function DashboardPage() {
  const { user } = await requireBuyer();

  return (
    <>
      <PageHeader title={`Welcome, ${user.firstName}`} subtitle="Your AgriSync account at a glance" />
      <SectionCard title="Your account" className="max-w-30rem">
        <DetailList
          items={[
            { label: "Name", value: `${user.firstName} ${user.lastName}` },
            { label: "Account type", value: ROLE_LABELS[user.role] },
            { label: "Email", value: user.email },
            { label: "Member since", value: new Date(user.createdAt).toLocaleDateString() },
          ]}
        />
      </SectionCard>
    </>
  );
}
