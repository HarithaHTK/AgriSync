import type { Metadata } from "next";
import { Message } from "primereact/message";
import { MyOffersView } from "@/components/offers/my-offers-view";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireSeller } from "@/lib/session";
import type { ProduceOffer } from "@/lib/types";

export const metadata: Metadata = { title: "My produce · AgriSync Seller" };

/** The seller's produce offers in the market, and the requests on them. */
export default async function SellerProducePage() {
  const { user } = await requireSeller();
  const res = await backendFetch("/api/offers/mine").catch(() => null);
  const offers = res?.ok ? ((await res.json()) as ProduceOffer[]) : [];

  return (
    <>
      <PageHeader
        title="My produce"
        subtitle="Stock you have ready to sell, and buyers' requests for it"
        breadcrumbs={[{ label: "Dashboard", href: "/seller" }, { label: "My produce" }]}
      />
      {!res?.ok && (
        <Message
          severity="error"
          text={`Could not load your offers${res?.status ? ` (HTTP ${res.status})` : ""}.`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <MyOffersView offers={offers} viewer="SELLER" ordersHref="/seller/orders" posterName={`${user.firstName} ${user.lastName}`} />
    </>
  );
}
