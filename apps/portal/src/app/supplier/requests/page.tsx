import type { Metadata } from "next";
import { Message } from "primereact/message";
import { PageHeader } from "@/components/page-header";
import { SellerRequestsView } from "@/components/supply-requests/seller-requests-view";
import { backendFetch, requireSupplier } from "@/lib/session";
import type { SupplyRequest } from "@/lib/types";

export const metadata: Metadata = { title: "My requests · AgriSync Supplier" };

/** The supply requests this supplier has sent from the feed, and where each one stands. */
export default async function SupplierRequestsPage() {
  await requireSupplier();
  const res = await backendFetch("/api/supply-requests/mine").catch(() => null);
  const requests = res?.ok ? ((await res.json()) as SupplyRequest[]) : [];

  return (
    <>
      <PageHeader
        title="My requests"
        subtitle="Offers you've sent to sellers and buyers from the feed"
        breadcrumbs={[{ label: "Dashboard", href: "/supplier" }, { label: "My requests" }]}
      />
      {!res?.ok && (
        <Message
          severity="error"
          text={`Could not load your requests${res?.status ? ` (HTTP ${res.status})` : ""}.`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <SellerRequestsView requests={requests} basePath="/supplier" />
    </>
  );
}
