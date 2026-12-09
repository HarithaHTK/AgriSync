import type { Metadata } from "next";
import { Message } from "primereact/message";
import { PageHeader } from "@/components/page-header";
import { SupplyDemandView } from "@/components/supply-demand/supply-demand-view";
import { backendFetch, requireBuyer } from "@/lib/session";
import type { Demand, FeedPost, Product, Supply, SupplyRequest, OfferRequest, Trader, TradeRequest } from "@/lib/types";

export const metadata: Metadata = { title: "Supply & demand · AgriSync" };

async function load<T>(path: string): Promise<{ data: T[]; status: number | null }> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? { data: (await res.json()) as T[], status: null } : { data: [], status: res?.status ?? 0 };
}

/** Each buyer/seller's daily, weekly and monthly demands, and the supplies recorded against them. */
export default async function SupplyDemandPage() {
  const { user } = await requireBuyer();
  const [demands, supplies, products, posts, requests, traders, sent, trades] = await Promise.all([
    load<Demand>("/api/demands"),
    load<Supply>("/api/supplies"),
    load<Product>("/api/products"),
    load<FeedPost>("/api/feed/mine"),
    load<SupplyRequest>("/api/supply-requests"),
    load<Trader>("/api/traders"),
    load<OfferRequest>("/api/offer-requests/mine"),
    load<TradeRequest>("/api/trade-requests?direction=BUY"),
  ]);
  const failed = [demands, supplies, products, posts, requests, traders, sent, trades].find((r) => r.status !== null);

  return (
    <>
      <PageHeader
        title="Supply & demand"
        subtitle="What you need, and what your suppliers have delivered"
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Supply & demand" }]}
      />
      {failed && (
        <Message
          severity="error"
          text={`Could not load your supply & demand${failed.status ? ` (HTTP ${failed.status})` : ""}.`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <SupplyDemandView
        demands={demands.data}
        supplies={supplies.data}
        products={products.data}
        posts={posts.data}
        requests={requests.data}
        traders={traders.data}
        buyerName={`${user.firstName} ${user.lastName}`}
        sentRequests={sent.data}
        tradeRequests={trades.data}
      />
    </>
  );
}
