import type { Metadata } from "next";
import { MarketCharts } from "@/components/dashboard/market-charts";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireSeller } from "@/lib/session";
import type { MarketInsights } from "@/lib/types";

export const metadata: Metadata = { title: "Seller Dashboard · AgriSync" };

/** One insight endpoint for the dashboard; null when it couldn't be loaded, so that section shows an error and the rest still renders. */
async function load<T>(path: string): Promise<T | null> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? ((await res.json()) as T) : null;
}

/** Seller dashboard. Buyers and admins are redirected to their own portals. */
export default async function SellerDashboardPage() {
  const { user } = await requireSeller();
  const market = await load<MarketInsights>("/api/market/insights");

  return (
    <>
      <PageHeader title={`Welcome, ${user.firstName}`} subtitle="How the market is going: what's needed, for sale and coming" />
      <MarketCharts insights={market} href="/seller/feed" linkLabel="Go to Market" />
    </>
  );
}
