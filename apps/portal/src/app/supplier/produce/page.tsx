import type { Metadata } from "next";
import { Message } from "primereact/message";
import { SellingBrief } from "@/components/assistant/selling-brief";
import { MyOffersView } from "@/components/offers/my-offers-view";
import { PageHeader } from "@/components/page-header";
import { SellerStockTabs } from "@/components/stock/seller-stock-tabs";
import { sellerStockTabOf } from "@/components/stock/stock-utils";
import { backendFetch, requireSupplier } from "@/lib/session";
import type { ProduceOffer, Product, SellerIncoming, SellerOrder, StockLot, Trader, WasteRecord } from "@/lib/types";

export const metadata: Metadata = { title: "My stocks · AgriSync Supplier" };

async function load<T>(path: string): Promise<{ data: T[]; ok: boolean; status: number | null }> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? { data: (await res.json()) as T[], ok: true, status: null } : { data: [], ok: false, status: res?.status ?? null };
}

/**
 * The supplier's stock, batch by batch: lots in stock with their quality checks, supply on its way, orders to deliver
 * (outgoing) and delivered (released) with what covers them, waste, and what's on the market.
 */
export default async function SupplierProducePage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const { user } = await requireSupplier();
  const { tab: raw } = await searchParams;
  const [lots, incoming, orders, waste, offers, products, traders] = await Promise.all([
    load<StockLot>("/api/stock/lots"),
    load<SellerIncoming>("/api/stock/seller/incoming"),
    load<SellerOrder>("/api/orders"),
    load<WasteRecord>("/api/stock/waste"),
    load<ProduceOffer>("/api/offers/mine"),
    load<Product>("/api/products"),
    load<Trader>("/api/traders"),
  ]);
  const failed = (
    [
      [lots, "stock"],
      [incoming, "incoming supply"],
      [orders, "orders"],
      [waste, "waste records"],
      [offers, "offers"],
    ] as const
  )
    .filter(([r]) => !r.ok)
    .map(([r, label]) => `${label}${r.status ? ` (HTTP ${r.status})` : ""}`);

  return (
    <>
      <PageHeader
        title="My stocks"
        subtitle="Receive what you bought, keep it by batch, assign it to your orders, and sell the rest"
        breadcrumbs={[{ label: "Dashboard", href: "/supplier" }, { label: "My stocks" }]}
      />
      <SellingBrief page="stocks" />
      {failed.length > 0 && (
        <Message severity="error" text={`Could not load your ${failed.join(", ")}.`} className="w-full justify-content-start mb-3" />
      )}
      <SellerStockTabs
        basePath="/supplier"
        initialTab={sellerStockTabOf(raw)}
        lots={lots.data}
        products={products.data}
        traders={traders.data}
        incoming={incoming.data}
        orders={orders.data}
        waste={waste.data}
        offerCount={offers.data.length}
        pendingOfferRequests={offers.data.reduce((n, o) => n + o.pendingRequests, 0)}
        market={<MyOffersView offers={offers.data} viewer="SUPPLIER" ordersHref="/supplier/orders" posterName={`${user.firstName} ${user.lastName}`} />}
      />
    </>
  );
}
