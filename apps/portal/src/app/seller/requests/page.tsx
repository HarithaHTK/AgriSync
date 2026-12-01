import type { Metadata } from "next";
import { Message } from "primereact/message";
import { PageHeader } from "@/components/page-header";
import { SellerRequestsView } from "@/components/supply-requests/seller-requests-view";
import { backendFetch, requireSeller } from "@/lib/session";
import type { SupplyRequest } from "@/lib/types";

export const metadata: Metadata = { title: "My requests · AgriSync Seller" };

/** The supply requests this seller has sent from the feed, and where each one stands. */
export default async function SellerRequestsPage() {
  await requireSeller();
  const res = await backendFetch("/api/supply-requests/mine").catch(() => null);
  const requests = res?.ok ? ((await res.json()) as SupplyRequest[]) : [];

  return (
    <>
      <PageHeader
        title="My requests"
        subtitle="Offers you've sent to buyers from the feed"
        breadcrumbs={[{ label: "Dashboard", href: "/seller" }, { label: "My requests" }]}
      />
      {!res?.ok && (
        <Message
          severity="error"
          text={`Could not load your requests${res?.status ? ` (HTTP ${res.status})` : ""}.`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <SellerRequestsView requests={requests} basePath="/seller" />
    </>
  );
}
