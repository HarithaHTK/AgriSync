import type { Metadata } from "next";
import { Message } from "primereact/message";
import { MyOffersView } from "@/components/offers/my-offers-view";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireBuyer } from "@/lib/session";
import type { ProduceOffer } from "@/lib/types";

export const metadata: Metadata = { title: "My produce · AgriSync" };

/** Extra stock the buyer wants to sell, and the requests on it. */
export default async function BuyerProducePage() {
  const { user } = await requireBuyer();
  const res = await backendFetch("/api/offers/mine").catch(() => null);
  const offers = res?.ok ? ((await res.json()) as ProduceOffer[]) : [];

  return (
    <>
      <PageHeader
        title="My produce"
        subtitle="Extra stock you want to sell, and others' requests for it"
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "My produce" }]}
      />
      {!res?.ok && (
        <Message
          severity="error"
          text={`Could not load your produce${res?.status ? ` (HTTP ${res.status})` : ""}.`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <MyOffersView offers={offers} viewer="BUYER" ordersHref="/dashboard/orders" posterName={`${user.firstName} ${user.lastName}`} />
    </>
  );
}
