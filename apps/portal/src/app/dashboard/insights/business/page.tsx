import type { Metadata } from "next";
import { InsightsPanel } from "@/components/stock/insights-panel";
import { InsightsBrief } from "@/components/insights/insights-brief";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireBuyer } from "@/lib/session";
import type { StockFinance } from "@/lib/types";

export const metadata: Metadata = { title: "Business · AgriSync" };

/**
 * How money moves through the buyer's stock: what was paid for stock received and where it went, what incoming
 * supplies will cost, what was lost to waste, and what selling on the market earned.
 */
export default async function BuyerInsightsPage() {
  await requireBuyer();
  const res = await backendFetch("/api/stock/finance").catch(() => null);
  const finance = res?.ok ? ((await res.json()) as StockFinance) : null;

  return (
    <>
      <PageHeader
        title="Business"
        subtitle="Where your money goes: stock paid for, still to pay, lost to waste, and earned on the market. Amounts are quantity × the supply's unit price."
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Business" }]}
      />
      <InsightsBrief tab="business" />
      <InsightsPanel finance={finance} />
    </>
  );
}
