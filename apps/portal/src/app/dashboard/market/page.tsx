import type { Metadata } from "next";
import { Message } from "primereact/message";
import { MarketTabs } from "@/components/offers/market-tabs";
import { marketTabOf } from "@/components/offers/offer-utils";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireBuyer } from "@/lib/session";
import type { Demand, FeedPost, OfferRequest, ProduceOffer } from "@/lib/types";

export const metadata: Metadata = { title: "Market · AgriSync" };

async function load<T>(path: string): Promise<{ data: T[]; ok: boolean; status: number | null }> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? { data: (await res.json()) as T[], ok: true, status: null } : { data: [], ok: false, status: res?.status ?? null };
}

/**
 * The buyer's Market: other buyers' demands (view only), sellers' stock and suppliers' produce, as tabs. Buyers
 * request part of an offer for one of their demands.
 */
export default async function BuyerMarketPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requireBuyer();
  const { tab: raw } = await searchParams;
  const [posts, offers, mine, demands, myPosts] = await Promise.all([
    load<FeedPost>("/api/feed"),
    load<ProduceOffer>("/api/offers"),
    load<OfferRequest>("/api/offer-requests/mine"),
    load<Demand>("/api/demands"),
    load<FeedPost>("/api/feed/mine"),
  ]);
  const failed = [
    !posts.ok && `buyer demands${posts.status ? ` (HTTP ${posts.status})` : ""}`,
    !offers.ok && `produce offers${offers.status ? ` (HTTP ${offers.status})` : ""}`,
  ].filter(Boolean);

  return (
    <>
      <PageHeader
        title="Market"
        subtitle="What other buyers need, what sellers have in stock and what suppliers have grown"
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Market" }]}
      />
      {failed.length > 0 && (
        <Message severity="error" text={`Could not load ${failed.join(" or ")}.`} className="w-full justify-content-start mb-3" />
      )}
      <MarketTabs
        viewer="BUYER"
        initialTab={marketTabOf(raw)}
        posts={posts.data}
        offers={offers.data}
        offerRequests={mine.data}
        demands={demands.data}
        myPosts={myPosts.data}
      />
    </>
  );
}
