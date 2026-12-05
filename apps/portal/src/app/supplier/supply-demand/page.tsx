import type { Metadata } from "next";
import { Message } from "primereact/message";
import { PageHeader } from "@/components/page-header";
import { sellerSdTabOf } from "@/components/supply-demand/seller-sd-utils";
import { SellerSupplyDemandView } from "@/components/supply-demand/seller-supply-demand-view";
import { backendFetch, requireSupplier } from "@/lib/session";
import type { Demand, FeedPost, OfferRequest, Product, SellerOrder, Supply, SupplyRequest, Trader, TradeRequest } from "@/lib/types";

export const metadata: Metadata = { title: "Supply & demand · AgriSync Supplier" };

async function load<T>(path: string): Promise<{ data: T[]; ok: boolean; status: number | null }> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? { data: (await res.json()) as T[], ok: true, status: null } : { data: [], ok: false, status: res?.status ?? null };
}

/**
 * The supplier's supply & demand: their orders (accepted selling requests, on the market and off it) and stock demands,
 * and what fills them (supplier pieces, stock from lots, supplies and buying requests).
 */
export default async function SupplierSupplyDemandPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const { user } = await requireSupplier();
  const { tab: raw } = await searchParams;
  const initialTab = sellerSdTabOf(raw);
  const [orders, demands, supplies, posts, supplyRequests, offerRequests, tradeRequests, traders, products] = await Promise.all([
    load<SellerOrder>("/api/orders"),
    load<Demand>("/api/demands"),
    load<Supply>("/api/supplies"),
    load<FeedPost>("/api/feed/mine"),
    load<SupplyRequest>("/api/supply-requests"),
    load<OfferRequest>("/api/offer-requests/mine"),
    load<TradeRequest>("/api/trade-requests"),
    load<Trader>("/api/traders"),
    load<Product>("/api/products"),
  ]);
  const failed = (
    [
      [orders, "orders"],
      [demands, "stock demands"],
      [supplies, "supplies"],
      [supplyRequests, "requests to review"],
    ] as const
  )
    .filter(([r]) => !r.ok)
    .map(([r, label]) => `${label}${r.status ? ` (HTTP ${r.status})` : ""}`);

  return (
    <>
      <PageHeader
        title="Supply & demand"
        subtitle="What you need to supply (your orders and stock demands), and what fills it"
        breadcrumbs={[{ label: "Dashboard", href: "/supplier" }, { label: "Supply & demand" }]}
      />
      {failed.length > 0 && (
        <Message severity="error" text={`Could not load your ${failed.join(", ")}.`} className="w-full justify-content-start mb-3" />
      )}
      <SellerSupplyDemandView
        basePath="/supplier"
        initialTab={initialTab}
        orders={orders.data}
        demands={demands.data}
        supplies={supplies.data}
        posts={posts.data}
        supplyRequests={supplyRequests.data}
        offerRequests={offerRequests.data}
        tradeRequests={tradeRequests.data}
        traders={traders.data}
        products={products.data}
        sellerName={`${user.firstName} ${user.lastName}`}
      />
    </>
  );
}
