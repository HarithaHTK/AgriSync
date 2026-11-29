import type { Metadata } from "next";
import { DetailList } from "@/components/detail-list";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { requireSeller } from "@/lib/session";
import { ROLE_LABELS } from "@/lib/types";

export const metadata: Metadata = { title: "Seller Dashboard · AgriSync" };

/** Seller dashboard. Buyers and admins are redirected to their own portals. */
export default async function SellerDashboardPage() {
  const { user } = await requireSeller();

  return (
    <>
      <PageHeader title={`Welcome, ${user.firstName}`} subtitle="Your AgriSync seller account at a glance" />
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
