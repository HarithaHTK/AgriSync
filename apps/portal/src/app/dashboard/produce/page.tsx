import type { Metadata } from "next";
import { Message } from "primereact/message";
import { MyOffersView } from "@/components/offers/my-offers-view";
import { PageHeader } from "@/components/page-header";
import { StockTabs } from "@/components/stock/stock-tabs";
import { stockTabOf } from "@/components/stock/stock-utils";
import { backendFetch, requireBuyer } from "@/lib/session";
import type { IncomingSupply, ProduceOffer, Product, ProductCategory, StockAllocation, StockFinance, StockLot, WasteRecord } from "@/lib/types";

export const metadata: Metadata = { title: "My stocks · AgriSync" };

async function load<T>(path: string): Promise<{ data: T[]; ok: boolean; status: number | null }> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? { data: (await res.json()) as T[], ok: true, status: null } : { data: [], ok: false, status: res?.status ?? null };
}

async function loadOne<T>(path: string): Promise<{ data: T | null; ok: boolean; status: number | null }> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? { data: (await res.json()) as T, ok: true, status: null } : { data: null, ok: false, status: res?.status ?? null };
}

/**
 * The buyer's stock from the supply & demand chain: allocate what's needed (smallest batch first), lots in stock with
 * their quality records, supplies on their way, produce for sale, and Insights: how money moves through the stock.
 */
export default async function BuyerProducePage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const { user } = await requireBuyer();
  const { tab: raw } = await searchParams;
  const [lots, releases, incoming, waste, products, categories, offers, finance] = await Promise.all([
    load<StockLot>("/api/stock/lots"),
    load<StockAllocation>("/api/stock/allocations"),
    load<IncomingSupply>("/api/stock/incoming"),
    load<WasteRecord>("/api/stock/waste"),
    load<Product>("/api/products"),
    load<ProductCategory>("/api/product-categories"),
    load<ProduceOffer>("/api/offers/mine"),
    loadOne<StockFinance>("/api/stock/finance"),
  ]);
  const failed = (
    [
      [lots, "stock"],
      [releases, "releases"],
      [incoming, "incoming supplies"],
      [waste, "waste records"],
      [products, "products"],
      [categories, "categories"],
      [offers, "produce on the market"],
      [finance, "stock insights"],
    ] as const
  )
    .filter(([r]) => !r.ok)
    .map(([r, label]) => `${label}${r.status ? ` (HTTP ${r.status})` : ""}`);

  return (
    <>
      <PageHeader
        title="My stocks"
        subtitle="Allocate stock you need, see what was released, track lots and their quality, what's on its way, and where the money goes"
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "My stocks" }]}
      />
      {failed.length > 0 && (
        <Message severity="error" text={`Could not load your ${failed.join(", ")}.`} className="w-full justify-content-start mb-3" />
      )}
      <StockTabs
        initialTab={stockTabOf(raw)}
        lots={lots.data}
        releases={releases.data}
        incoming={incoming.data}
        waste={waste.data}
        products={products.data}
        categories={categories.data}
        offerCount={offers.data.length}
        finance={finance.data}
        pendingOfferRequests={offers.data.reduce((n, o) => n + o.pendingRequests, 0)}
        market={
          <MyOffersView offers={offers.data} viewer="BUYER" title="Produce for sale" ordersHref="/dashboard/orders" posterName={`${user.firstName} ${user.lastName}`} />
        }
      />
    </>
  );
}
