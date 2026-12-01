import type { Metadata } from "next";
import { Message } from "primereact/message";
import { MarketView } from "@/components/offers/market-view";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireSeller } from "@/lib/session";
import type { OfferRequest, ProduceOffer, SellerOrder } from "@/lib/types";

export const metadata: Metadata = { title: "Supplier produce · AgriSync Seller" };

async function load<T>(path: string): Promise<{ data: T[]; ok: boolean; status: number | null }> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? { data: (await res.json()) as T[], ok: true, status: null } : { data: [], ok: false, status: res?.status ?? null };
}

/** Produce suppliers have published; sellers request part of an offer for one of their orders. */
export default async function SellerMarketPage() {
  await requireSeller();
  const [offers, mine, orders] = await Promise.all([
    load<ProduceOffer>("/api/offers"),
    load<OfferRequest>("/api/offer-requests/mine"),
    load<SellerOrder>("/api/orders"),
  ]);

  return (
    <>
      <PageHeader
        title="Supplier produce"
        subtitle="Produce suppliers have ready to sell, for your orders"
        breadcrumbs={[{ label: "Dashboard", href: "/seller" }, { label: "Supplier produce" }]}
      />
      {!offers.ok && (
        <Message
          severity="error"
          text={`Could not load the market${offers.status ? ` (HTTP ${offers.status})` : ""}.`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <MarketView offers={offers.data} myRequests={mine.data} viewer="SELLER" orders={orders.data} />
    </>
  );
}
