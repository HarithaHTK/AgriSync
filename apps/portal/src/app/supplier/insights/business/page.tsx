import type { Metadata } from "next";
import { Message } from "primereact/message";
import { SellerSalesPanel } from "@/components/insights/seller-sales-panel";
import { InsightsBrief } from "@/components/insights/insights-brief";
import { PageHeader } from "@/components/page-header";
import { InsightsPanel } from "@/components/stock/insights-panel";
import { backendFetch, requireSupplier } from "@/lib/session";
import type { SellerOrder, StockFinance } from "@/lib/types";

export const metadata: Metadata = { title: "Business · AgriSync Supplier" };

/**
 * The supplier's business: sales from their orders (what delivered orders earned and cost, margin, what open orders are
 * worth), then how money moves through their stock (paid, still to pay, lost to waste, earned on the market).
 */
export default async function SupplierBusinessPage() {
  await requireSupplier();
  const [financeRes, ordersRes] = await Promise.all([
    backendFetch("/api/stock/finance").catch(() => null),
    backendFetch("/api/orders").catch(() => null),
  ]);
  const finance = financeRes?.ok ? ((await financeRes.json()) as StockFinance) : null;
  const orders = ordersRes?.ok ? ((await ordersRes.json()) as SellerOrder[]) : null;

  return (
    <>
      <PageHeader
        title="Business"
        subtitle="What your orders earn and cost, and where the money for your stock goes. Amounts are quantity × unit price."
        breadcrumbs={[{ label: "Dashboard", href: "/supplier" }, { label: "Business" }]}
      />
      <InsightsBrief tab="business" />
      <div className="flex flex-column gap-4">
        <section>
          <h2 className="mt-0 mb-3 text-xl">Sales</h2>
          {orders ? (
            <SellerSalesPanel orders={orders} basePath="/supplier" />
          ) : (
            <Message severity="error" text={`Could not load your orders${ordersRes?.status ? ` (HTTP ${ordersRes.status})` : ""}.`} className="w-full justify-content-start" />
          )}
        </section>
        <section>
          <h2 className="mt-0 mb-3 text-xl">Stock</h2>
          <InsightsPanel finance={finance} viewer="SUPPLIER" />
        </section>
      </div>
    </>
  );
}
