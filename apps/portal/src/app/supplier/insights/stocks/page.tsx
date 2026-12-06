import type { Metadata } from "next";
import { Message } from "primereact/message";
import { InsightsBrief } from "@/components/insights/insights-brief";
import { PageHeader } from "@/components/page-header";
import { StockInsightsPanel } from "@/components/stock/stock-insights-panel";
import { backendFetch, requireSupplier } from "@/lib/session";
import type { StockInsight, StockLot } from "@/lib/types";

export const metadata: Metadata = { title: "Stocks · AgriSync Supplier" };

async function load<T>(path: string): Promise<{ data: T[]; ok: boolean; status: number | null }> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? { data: (await res.json()) as T[], ok: true, status: null } : { data: [], ok: false, status: res?.status ?? null };
}

/**
 * A quick read of the supplier's stock from what they record under My stocks: what's in stock, what needs attention,
 * how each product behaves (shelf life, how fast it runs out, waste) and what's coming.
 */
export default async function SupplierStockInsightsPage() {
  await requireSupplier();
  const [insights, lots] = await Promise.all([load<StockInsight>("/api/stock/insights"), load<StockLot>("/api/stock/lots")]);
  const failed = (
    [
      [insights, "stock insights"],
      [lots, "lots in stock"],
    ] as const
  )
    .filter(([r]) => !r.ok)
    .map(([r, label]) => `${label}${r.status ? ` (HTTP ${r.status})` : ""}`);

  return (
    <>
      <PageHeader
        title="Stocks"
        subtitle="What's in stock, what needs attention, how each product lasts and runs out, waste, and what's coming"
        breadcrumbs={[{ label: "Dashboard", href: "/supplier" }, { label: "Stocks" }]}
      />
      <InsightsBrief tab="stocks" />
      {failed.length > 0 && (
        <Message severity="error" text={`Could not load your ${failed.join(", ")}.`} className="w-full justify-content-start mb-3" />
      )}
      <StockInsightsPanel insights={insights.data} lots={lots.data} stockHref="/supplier/produce" viewer="SUPPLIER" />
    </>
  );
}
