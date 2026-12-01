import type { Metadata } from "next";
import { Message } from "primereact/message";
import { PageHeader } from "@/components/page-header";
import { myRequestTabOf } from "@/components/supply-requests/request-utils";
import { SellerMyRequestsTabs } from "@/components/supply-requests/seller-my-requests-tabs";
import { backendFetch, requireSeller } from "@/lib/session";
import type { OfferRequest, SupplyRequest } from "@/lib/types";

export const metadata: Metadata = { title: "My requests · AgriSync Seller" };

async function load<T>(path: string): Promise<{ data: T[]; ok: boolean; status: number | null }> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? { data: (await res.json()) as T[], ok: true, status: null } : { data: [], ok: false, status: res?.status ?? null };
}

/**
 * The seller's requests, in two tabs: Selling (offers to supply buyers, sent from the feed) and Buying (requests on
 * other sellers' stock and suppliers' produce, for an order or their own stock).
 */
export default async function SellerRequestsPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requireSeller();
  const { tab: raw } = await searchParams;
  const [supplyRequests, offerRequests] = await Promise.all([
    load<SupplyRequest>("/api/supply-requests/mine"),
    load<OfferRequest>("/api/offer-requests/mine"),
  ]);
  const failed = [
    !supplyRequests.ok && `requests to sell${supplyRequests.status ? ` (HTTP ${supplyRequests.status})` : ""}`,
    !offerRequests.ok && `requests to gain stock${offerRequests.status ? ` (HTTP ${offerRequests.status})` : ""}`,
  ].filter(Boolean);

  return (
    <>
      <PageHeader
        title="My requests"
        subtitle="Requests to sell to buyers, and requests to gain stock from other sellers and suppliers"
        breadcrumbs={[{ label: "Dashboard", href: "/seller" }, { label: "My requests" }]}
      />
      {failed.length > 0 && (
        <Message severity="error" text={`Could not load your ${failed.join(" or ")}.`} className="w-full justify-content-start mb-3" />
      )}
      <SellerMyRequestsTabs initialTab={myRequestTabOf(raw)} supplyRequests={supplyRequests.data} offerRequests={offerRequests.data} />
    </>
  );
}
