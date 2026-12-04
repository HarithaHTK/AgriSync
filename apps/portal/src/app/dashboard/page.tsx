import type { Metadata } from "next";
import { DetailList } from "@/components/detail-list";
import { BusinessCharts } from "@/components/dashboard/business-charts";
import { MarketCharts } from "@/components/dashboard/market-charts";
import { StockCharts } from "@/components/dashboard/stock-charts";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { backendFetch, requireBuyer } from "@/lib/session";
import { type MarketInsights, ROLE_LABELS, type StockFinance, type StockInsight } from "@/lib/types";

export const metadata: Metadata = { title: "Dashboard · AgriSync" };

/** One insight endpoint for the dashboard; null when it couldn't be loaded, so that section shows an error and the rest still renders. */
async function load<T>(path: string): Promise<T | null> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? ((await res.json()) as T) : null;
}

/** Buyer dashboard. Admins and sellers are redirected to their own portals. */
export default async function DashboardPage() {
  const { user } = await requireBuyer();
  const [finance, stock, market] = await Promise.all([
    load<StockFinance>("/api/stock/finance"),
    load<StockInsight[]>("/api/stock/insights"),
    load<MarketInsights>("/api/market/insights"),
  ]);

  return (
    <>
      <PageHeader title={`Welcome, ${user.firstName}`} subtitle="How your business, stock and the market are going" />
      <BusinessCharts finance={finance} />
      <StockCharts insights={stock} />
      <MarketCharts insights={market} href="/dashboard/insights/market" />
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
