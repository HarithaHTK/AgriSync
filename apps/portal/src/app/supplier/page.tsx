import type { Metadata } from "next";
import { DetailList } from "@/components/detail-list";
import { MarketCharts } from "@/components/dashboard/market-charts";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { backendFetch, requireSupplier } from "@/lib/session";
import { type MarketInsights, ROLE_LABELS } from "@/lib/types";

export const metadata: Metadata = { title: "Supplier Dashboard · AgriSync" };

/** One insight endpoint for the dashboard; null when it couldn't be loaded, so that section shows an error and the rest still renders. */
async function load<T>(path: string): Promise<T | null> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? ((await res.json()) as T) : null;
}

/** Supplier dashboard for producers and growers. Other roles are redirected to their own portals. */
export default async function SupplierDashboardPage() {
  const { user } = await requireSupplier();
  const market = await load<MarketInsights>("/api/market/insights");

  return (
    <>
      <PageHeader title={`Welcome, ${user.firstName}`} subtitle="Your AgriSync supplier account at a glance. Find work on the Market: sellers' orders that need suppliers, and buyers' demands shared with suppliers." />
      <MarketCharts insights={market} href="/supplier/feed" linkLabel="Go to Market" />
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
