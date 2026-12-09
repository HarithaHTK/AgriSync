import type { Metadata } from "next";
import { Message } from "primereact/message";
import { SellingBrief } from "@/components/assistant/selling-brief";
import { PageHeader } from "@/components/page-header";
import { myRequestTabOf, requestPlaceOf } from "@/components/supply-requests/request-utils";
import { MyRequestsTabs } from "@/components/supply-requests/my-requests-tabs";
import { backendFetch, requireSupplier } from "@/lib/session";
import type { Demand, OfferRequest, Product, SellerOrder, SupplyRequest, Trader, TradeRequest, ReceivedTradeRequest } from "@/lib/types";

export const metadata: Metadata = { title: "My requests · AgriSync Supplier" };

async function load<T>(path: string): Promise<{ data: T[]; ok: boolean; status: number | null }> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? { data: (await res.json()) as T[], ok: true, status: null } : { data: [], ok: false, status: res?.status ?? null };
}

/**
 * The supplier's requests, in two tabs: On market (offers to supply buyers from the feed, and requests on sellers' and
 * other suppliers' stock) and Off market (requests with their traders), each with Selling and Buying.
 */
export default async function SupplierRequestsPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requireSupplier();
  const { tab: raw, place } = await searchParams;
  const [supplyRequests, offerRequests, trades, traders, products, orders, onMyOffers, receivedTrades] = await Promise.all([
    load<SupplyRequest>("/api/supply-requests/mine"),
    load<OfferRequest>("/api/offer-requests/mine"),
    load<TradeRequest>("/api/trade-requests"),
    load<Trader>("/api/traders"),
    load<Product>("/api/products"),
    load<SellerOrder>("/api/orders"),
    load<OfferRequest>("/api/offer-requests"),
    load<ReceivedTradeRequest>("/api/trade-requests/received"),
  ]);
  const demands = await load<Demand>("/api/demands");
  const failed = [
    !trades.ok && `off-market requests${trades.status ? ` (HTTP ${trades.status})` : ""}`,
    !supplyRequests.ok && `requests to sell${supplyRequests.status ? ` (HTTP ${supplyRequests.status})` : ""}`,
    !offerRequests.ok && `requests to gain stock${offerRequests.status ? ` (HTTP ${offerRequests.status})` : ""}`,
  ].filter(Boolean);

  return (
    <>
      <PageHeader
        title="My requests"
        subtitle="Requests to supply buyers, sellers and other suppliers, and to gain stock from sellers and suppliers, on the market and off it"
        breadcrumbs={[{ label: "Dashboard", href: "/supplier" }, { label: "My requests" }]}
      />
      <SellingBrief page="requests" />
      {failed.length > 0 && (
        <Message severity="error" text={`Could not load your ${failed.join(" or ")}.`} className="w-full justify-content-start mb-3" />
      )}
      <MyRequestsTabs
        basePath="/supplier"
        initialTab={myRequestTabOf(raw)}
        initialPlace={requestPlaceOf(place)}
        supplyRequests={supplyRequests.data}
        offerRequests={offerRequests.data}
        receivedOfferRequests={onMyOffers.data}
        receivedTrades={receivedTrades.data}
        offMarket={{ requests: trades.data, traders: traders.data, products: products.data, orders: orders.data, demands: demands.data }}
      />
    </>
  );
}
