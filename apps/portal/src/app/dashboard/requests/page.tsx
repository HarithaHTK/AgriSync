import type { Metadata } from "next";
import { Message } from "primereact/message";
import { PageHeader } from "@/components/page-header";
import { myRequestTabOf } from "@/components/supply-requests/request-utils";
import { MyRequestsTabs } from "@/components/supply-requests/my-requests-tabs";
import { backendFetch, requireBuyer } from "@/lib/session";
import type { OfferRequest, SupplyRequest } from "@/lib/types";

export const metadata: Metadata = { title: "My requests · AgriSync" };

async function load<T>(path: string): Promise<{ data: T[]; ok: boolean; status: number | null }> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? { data: (await res.json()) as T[], ok: true, status: null } : { data: [], ok: false, status: res?.status ?? null };
}

/**
 * The buyer's requests, in two tabs: Selling (offers of extra stock to other buyers' demands and sellers' and
 * suppliers' orders) and Buying (requests on others' stock and produce for their demands).
 */
export default async function BuyerRequestsPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requireBuyer();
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
        subtitle="Offers of your extra stock, and requests for stock you need"
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "My requests" }]}
      />
      {failed.length > 0 && (
        <Message severity="error" text={`Could not load your ${failed.join(" or ")}.`} className="w-full justify-content-start mb-3" />
      )}
      <MyRequestsTabs basePath="/dashboard" initialTab={myRequestTabOf(raw)} supplyRequests={supplyRequests.data} offerRequests={offerRequests.data} />
    </>
  );
}
