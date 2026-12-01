import type { Metadata } from "next";
import { Message } from "primereact/message";
import { PageHeader } from "@/components/page-header";
import { SELLER_MARKET_TABS, type SellerMarketTab } from "@/components/offers/offer-utils";
import { SellerMarketTabs } from "@/components/offers/seller-market-tabs";
import { backendFetch, requireSeller } from "@/lib/session";
import type { FeedPost, OfferRequest, ProduceOffer, SellerOrder, SupplyRequest } from "@/lib/types";

export const metadata: Metadata = { title: "Market · AgriSync Seller" };

async function load<T>(path: string): Promise<{ data: T[]; ok: boolean; status: number | null }> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? { data: (await res.json()) as T[], ok: true, status: null } : { data: [], ok: false, status: res?.status ?? null };
}

/**
 * The seller's Market: buyers' demands from the feed, other sellers' stock (view only) and suppliers' produce, as
 * tabs. Closed feed posts and offers stay listed for transparency.
 */
export default async function SellerFeedPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requireSeller();
  const { tab: raw } = await searchParams;
  const initialTab = (SELLER_MARKET_TABS as readonly string[]).includes(raw as string) ? (raw as SellerMarketTab) : "demands";
  const [posts, supplyRequests, offers, offerRequests, orders] = await Promise.all([
    load<FeedPost>("/api/feed"),
    load<SupplyRequest>("/api/supply-requests/mine"),
    load<ProduceOffer>("/api/offers"),
    load<OfferRequest>("/api/offer-requests/mine"),
    load<SellerOrder>("/api/orders"),
  ]);
  const failed = [
    !posts.ok && `buyer demands${posts.status ? ` (HTTP ${posts.status})` : ""}`,
    !offers.ok && `produce offers${offers.status ? ` (HTTP ${offers.status})` : ""}`,
  ].filter(Boolean);

  return (
    <>
      <PageHeader
        title="Market"
        subtitle="What buyers need, what other sellers have in stock and what suppliers have grown"
        breadcrumbs={[{ label: "Dashboard", href: "/seller" }, { label: "Market" }]}
      />
      {failed.length > 0 && (
        <Message severity="error" text={`Could not load ${failed.join(" or ")}.`} className="w-full justify-content-start mb-3" />
      )}
      <SellerMarketTabs
        initialTab={initialTab}
        posts={posts.data}
        supplyRequests={supplyRequests.data}
        offers={offers.data}
        offerRequests={offerRequests.data}
        orders={orders.data}
      />
    </>
  );
}
