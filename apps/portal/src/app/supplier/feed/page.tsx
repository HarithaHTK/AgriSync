import type { Metadata } from "next";
import { Message } from "primereact/message";
import { MarketTabs } from "@/components/offers/market-tabs";
import { marketTabOf } from "@/components/offers/offer-utils";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireSupplier } from "@/lib/session";
import type { FeedPost, MarketInsights, OfferRequest, ProduceOffer, SellerOrder, SupplyRequest } from "@/lib/types";

export const metadata: Metadata = { title: "Market · AgriSync Supplier" };

async function load<T>(path: string): Promise<{ data: T[]; ok: boolean; status: number | null }> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? { data: (await res.json()) as T[], ok: true, status: null } : { data: [], ok: false, status: res?.status ?? null };
}

/** Every product's demand, stock and what's coming, for the Products tab; null if it couldn't be loaded. */
async function loadInsights(): Promise<MarketInsights | null> {
  const res = await backendFetch("/api/market/insights").catch(() => null);
  return res?.ok ? ((await res.json()) as MarketInsights) : null;
}

/**
 * The supplier's Market: buyers' demands shared with suppliers and sellers' and other suppliers' orders that need
 * suppliers (the feed), sellers' stock and other suppliers' produce, as tabs. Offers can be requested for one of the
 * supplier's orders or their own stock.
 */
export default async function SupplierFeedPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requireSupplier();
  const { tab: raw } = await searchParams;
  const [posts, supplyRequests, offers, offerRequests, orders, myPosts, myOffers, insights] = await Promise.all([
    load<FeedPost>("/api/feed"),
    load<SupplyRequest>("/api/supply-requests/mine"),
    load<ProduceOffer>("/api/offers"),
    load<OfferRequest>("/api/offer-requests/mine"),
    load<SellerOrder>("/api/orders"),
    load<FeedPost>("/api/feed/mine"),
    load<ProduceOffer>("/api/offers/mine"),
    loadInsights(),
  ]);
  const failed = [
    !posts.ok && `buyer demands${posts.status ? ` (HTTP ${posts.status})` : ""}`,
    !offers.ok && `produce offers${offers.status ? ` (HTTP ${offers.status})` : ""}`,
  ].filter(Boolean);

  return (
    <>
      <PageHeader
        title="Market"
        subtitle="What buyers need, what sellers have in stock and what other suppliers have grown"
        breadcrumbs={[{ label: "Dashboard", href: "/supplier" }, { label: "Market" }]}
      />
      {failed.length > 0 && (
        <Message severity="error" text={`Could not load ${failed.join(" or ")}.`} className="w-full justify-content-start mb-3" />
      )}
      <MarketTabs
        insights={insights}
        viewer="SUPPLIER"
        initialTab={marketTabOf(raw)}
        posts={posts.data}
        supplyRequests={supplyRequests.data}
        offers={offers.data}
        offerRequests={offerRequests.data}
        orders={orders.data}
        myPosts={myPosts.data}
        myOffers={myOffers.data}
      />
    </>
  );
}
