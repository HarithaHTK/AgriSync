import type { Metadata } from "next";
import { Message } from "primereact/message";
import { PageHeader } from "@/components/page-header";
import { myRequestTabOf } from "@/components/supply-requests/request-utils";
import { MyRequestsTabs } from "@/components/supply-requests/my-requests-tabs";
import { backendFetch, requireSupplier } from "@/lib/session";
import type { OfferRequest, SupplyRequest } from "@/lib/types";

export const metadata: Metadata = { title: "My requests · AgriSync Supplier" };

async function load<T>(path: string): Promise<{ data: T[]; ok: boolean; status: number | null }> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? { data: (await res.json()) as T[], ok: true, status: null } : { data: [], ok: false, status: res?.status ?? null };
}

/**
 * The supplier's requests, in two tabs: Selling (offers to supply buyers' demands and sellers' or other suppliers'
 * orders, sent from the feed) and Buying (requests on sellers' stock and other suppliers' produce, for an order or
 * their own stock).
 */
export default async function SupplierRequestsPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requireSupplier();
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
        subtitle="Requests to supply buyers, sellers and other suppliers, and requests to gain stock from sellers and suppliers"
        breadcrumbs={[{ label: "Dashboard", href: "/supplier" }, { label: "My requests" }]}
      />
      {failed.length > 0 && (
        <Message severity="error" text={`Could not load your ${failed.join(" or ")}.`} className="w-full justify-content-start mb-3" />
      )}
      <MyRequestsTabs basePath="/supplier" initialTab={myRequestTabOf(raw)} supplyRequests={supplyRequests.data} offerRequests={offerRequests.data} />
    </>
  );
}
