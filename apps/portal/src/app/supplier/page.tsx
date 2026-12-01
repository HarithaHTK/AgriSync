import type { Metadata } from "next";
import { DetailList } from "@/components/detail-list";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { requireSupplier } from "@/lib/session";
import { ROLE_LABELS } from "@/lib/types";

export const metadata: Metadata = { title: "Supplier Dashboard · AgriSync" };

/** Supplier dashboard for producers and growers. Other roles are redirected to their own portals. */
export default async function SupplierDashboardPage() {
  const { user } = await requireSupplier();

  return (
    <>
      <PageHeader title={`Welcome, ${user.firstName}`} subtitle="Your AgriSync supplier account at a glance. Find work on the Market: sellers' orders that need suppliers, and buyers' demands shared with suppliers." />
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
