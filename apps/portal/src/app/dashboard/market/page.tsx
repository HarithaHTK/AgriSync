import type { Metadata } from "next";
import { Message } from "primereact/message";
import { MarketBrief } from "@/components/offers/market-brief";
import { MarketTabs } from "@/components/offers/market-tabs";
import { marketTabOf } from "@/components/offers/offer-utils";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireBuyer } from "@/lib/session";
import type { Demand, FeedPost, MarketInsights, OfferRequest, ProduceOffer, SupplyRequest, FarmLand, LandRequest } from "@/lib/types";

export const metadata: Metadata = { title: "Market · AgriSync" };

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
 * The buyer's Market: demands and orders shared with buyers (offer extra stock to them), and the stock and produce
 * buyers, sellers and suppliers want to sell (request part of it for a demand), as tabs.
 */
export default async function BuyerMarketPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requireBuyer();
  const { tab: raw } = await searchParams;
  const [posts, offers, mine, demands, myPosts, myOffers, supplyRequests, insights] = await Promise.all([
    load<FeedPost>("/api/feed"),
    load<ProduceOffer>("/api/offers"),
    load<OfferRequest>("/api/offer-requests/mine"),
    load<Demand>("/api/demands"),
    load<FeedPost>("/api/feed/mine"),
    load<ProduceOffer>("/api/offers/mine"),
    load<SupplyRequest>("/api/supply-requests/mine"),
    loadInsights(),
  ]);
  // Land for crops, and the viewer's requests to grow on it.
  const [lands, landRequests] = await Promise.all([load<FarmLand>("/api/farm-lands"), load<LandRequest>("/api/land-requests/mine")]);
  const failed = [
    !posts.ok && `buyer demands${posts.status ? ` (HTTP ${posts.status})` : ""}`,
    !offers.ok && `produce offers${offers.status ? ` (HTTP ${offers.status})` : ""}`,
  ].filter(Boolean);

  return (
    <>
      <PageHeader
        title="Market"
        subtitle="What others need, and the stock and produce buyers, sellers and suppliers want to sell"
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Market" }]}
      />
      {failed.length > 0 && (
        <Message severity="error" text={`Could not load ${failed.join(" or ")}.`} className="w-full justify-content-start mb-3" />
      )}
      <MarketBrief />
      <MarketTabs
        insights={insights}
        viewer="BUYER"
        initialTab={marketTabOf(raw)}
        posts={posts.data}
        offers={offers.data}
        offerRequests={mine.data}
        demands={demands.data}
        lands={lands.data}
        landRequests={landRequests.data}
        myPosts={myPosts.data}
        myOffers={myOffers.data}
        supplyRequests={supplyRequests.data}
      />
    </>
  );
}
