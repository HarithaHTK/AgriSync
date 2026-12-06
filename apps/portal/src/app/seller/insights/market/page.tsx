import type { Metadata } from "next";
import { Message } from "primereact/message";
import { MarketInsightsPanel } from "@/components/market/market-insights-panel";
import { InsightsBrief } from "@/components/insights/insights-brief";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireSeller } from "@/lib/session";
import type { MarketInsights } from "@/lib/types";

export const metadata: Metadata = { title: "Market insights · AgriSync Seller" };

/** The market at a glance: what's needed, what's for sale now, and what's coming, product by product. */
export default async function SellerMarketInsightsPage() {
  await requireSeller();
  const res = await backendFetch("/api/market/insights").catch(() => null);
  const insights = res?.ok ? ((await res.json()) as MarketInsights) : null;

  return (
    <>
      <PageHeader
        title="Market"
        subtitle="What the market needs, what's for sale now, and what's coming, product by product"
        breadcrumbs={[{ label: "Dashboard", href: "/seller" }, { label: "Market insights" }]}
      />
      <InsightsBrief tab="market" />
      {insights ? (
        <MarketInsightsPanel insights={insights} marketHref="/seller/feed" />
      ) : (
        <Message
          severity="error"
          text={`Could not load market insights${res?.status ? ` (HTTP ${res.status})` : ""}.`}
          className="w-full justify-content-start"
        />
      )}
    </>
  );
}
