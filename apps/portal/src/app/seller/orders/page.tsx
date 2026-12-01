import type { Metadata } from "next";
import { Message } from "primereact/message";
import { OrdersView } from "@/components/orders/orders-view";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireSeller } from "@/lib/session";
import type { SellerOrder } from "@/lib/types";

export const metadata: Metadata = { title: "Orders · AgriSync Seller" };

/** Requests buyers accepted, which the seller now fills, from their own stock or smaller suppliers. */
export default async function SellerOrdersPage() {
  await requireSeller();
  const res = await backendFetch("/api/orders").catch(() => null);
  const orders = res?.ok ? ((await res.json()) as SellerOrder[]) : [];

  return (
    <>
      <PageHeader
        title="Orders"
        subtitle="Requests buyers accepted, and how you're filling them"
        breadcrumbs={[{ label: "Dashboard", href: "/seller" }, { label: "Orders" }]}
      />
      {!res?.ok && (
        <Message
          severity="error"
          text={`Could not load your orders${res?.status ? ` (HTTP ${res.status})` : ""}.`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <OrdersView orders={orders} basePath="/seller" canSplit />
    </>
  );
}
