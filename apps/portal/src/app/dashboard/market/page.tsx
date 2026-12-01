import type { Metadata } from "next";
import { Message } from "primereact/message";
import { MarketView } from "@/components/offers/market-view";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireBuyer } from "@/lib/session";
import type { Demand, OfferRequest, ProduceOffer } from "@/lib/types";

export const metadata: Metadata = { title: "Market · AgriSync" };

async function load<T>(path: string): Promise<{ data: T[]; ok: boolean; status: number | null }> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? { data: (await res.json()) as T[], ok: true, status: null } : { data: [], ok: false, status: res?.status ?? null };
}

/** Produce sellers and suppliers have published; buyers request part of an offer for one of their demands. */
export default async function BuyerMarketPage() {
  await requireBuyer();
  const [offers, mine, demands] = await Promise.all([
    load<ProduceOffer>("/api/offers"),
    load<OfferRequest>("/api/offer-requests/mine"),
    load<Demand>("/api/demands"),
  ]);

  return (
    <>
      <PageHeader
        title="Market"
        subtitle="Produce sellers and suppliers have ready to sell"
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Market" }]}
      />
      {!offers.ok && (
        <Message
          severity="error"
          text={`Could not load the market${offers.status ? ` (HTTP ${offers.status})` : ""}.`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <MarketView
        offers={offers.data}
        myRequests={mine.data}
        viewer="BUYER"
        demands={demands.data}
        title="Market"
        intro="Produce sellers and suppliers have ready to sell. Found something you need? Request part of it for one of your demands; if the poster accepts, it's added to your supplies at their price."
      />
    </>
  );
}
