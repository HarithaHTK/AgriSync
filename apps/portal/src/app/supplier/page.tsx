import type { Metadata } from "next";
import { BusinessCharts } from "@/components/dashboard/business-charts";
import { MarketCharts } from "@/components/dashboard/market-charts";
import { StockCharts } from "@/components/dashboard/stock-charts";
import { DailyBrief } from "@/components/dashboard/daily-brief";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireSupplier } from "@/lib/session";
import type { MarketInsights, SellerOrder, StockFinance, StockInsight } from "@/lib/types";

export const metadata: Metadata = { title: "Supplier Dashboard · AgriSync" };

/** One insight endpoint for the dashboard; null when it couldn't be loaded, so that section shows an error and the rest still renders. */
async function load<T>(path: string): Promise<T | null> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? ((await res.json()) as T) : null;
}

/** Supplier dashboard: the market first, then their business (sales and stock money), then their stock. */
export default async function SupplierDashboardPage() {
  const { user } = await requireSupplier();
  const [market, finance, stock, orders] = await Promise.all([
    load<MarketInsights>("/api/market/insights"),
    load<StockFinance>("/api/stock/finance"),
    load<StockInsight[]>("/api/stock/insights"),
    load<SellerOrder[]>("/api/orders"),
  ]);

  return (
    <>
      <PageHeader title={`Welcome, ${user.firstName}`} subtitle="How the market, your business and your stock are going" />
      <DailyBrief />
      <MarketCharts insights={market} href="/supplier/feed" linkLabel="Go to Market" />
      <BusinessCharts finance={finance} href="/supplier/insights/business" viewer="SUPPLIER" orders={orders} />
      <StockCharts insights={stock} href="/supplier/insights/stocks" viewer="SUPPLIER" />
    </>
  );
}
