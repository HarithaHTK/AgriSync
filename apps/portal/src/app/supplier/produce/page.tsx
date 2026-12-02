import type { Metadata } from "next";
import { Message } from "primereact/message";
import { MyOffersView } from "@/components/offers/my-offers-view";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireSupplier } from "@/lib/session";
import type { ProduceOffer } from "@/lib/types";

export const metadata: Metadata = { title: "My produce · AgriSync Supplier" };

/** The supplier's produce offers in the market, and the requests on them. */
export default async function SupplierProducePage() {
  const { user } = await requireSupplier();
  const res = await backendFetch("/api/offers/mine").catch(() => null);
  const offers = res?.ok ? ((await res.json()) as ProduceOffer[]) : [];

  return (
    <>
      <PageHeader
        title="My produce"
        subtitle="Produce you have ready to sell, and buyers' and sellers' requests for it"
        breadcrumbs={[{ label: "Dashboard", href: "/supplier" }, { label: "My produce" }]}
      />
      {!res?.ok && (
        <Message
          severity="error"
          text={`Could not load your offers${res?.status ? ` (HTTP ${res.status})` : ""}.`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <MyOffersView offers={offers} viewer="SUPPLIER" ordersHref="/supplier/orders" posterName={`${user.firstName} ${user.lastName}`} />
    </>
  );
}
