import type { Metadata } from "next";
import { BusinessCharts } from "@/components/dashboard/business-charts";
import { MarketCharts } from "@/components/dashboard/market-charts";
import { StockCharts } from "@/components/dashboard/stock-charts";
import { DailyBrief } from "@/components/dashboard/daily-brief";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireBuyer } from "@/lib/session";
import type { MarketInsights, StockFinance, StockInsight } from "@/lib/types";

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
      <DailyBrief />
      <BusinessCharts finance={finance} />
      <StockCharts insights={stock} />
      <MarketCharts insights={market} href="/dashboard/insights/market" />
    </>
  );
}
