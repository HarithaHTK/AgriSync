import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Message } from "primereact/message";
import { OrderDetailView } from "@/components/orders/order-detail-view";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireSeller } from "@/lib/session";
import type { SellerOrder, SupplyRequest } from "@/lib/types";

export const metadata: Metadata = { title: "Order · AgriSync Seller" };

/** One order: manage its status and the smaller suppliers it's split across. */
export default async function SellerOrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSeller();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [res, reqs] = await Promise.all([
    backendFetch(`/api/orders/${id}`).catch(() => null),
    backendFetch("/api/supply-requests").catch(() => null),
  ]);
  if (res?.status === 404) notFound();
  const order = res?.ok ? ((await res.json()) as SellerOrder) : null;
  // Suppliers' requests on this order, from everything waiting on the seller's decision.
  const supplierRequests = reqs?.ok ? ((await reqs.json()) as SupplyRequest[]).filter((r) => r.targetOrderId === id) : [];

  return (
    <>
      <PageHeader
        title={order ? `${order.product} for ${order.buyer.firstName} ${order.buyer.lastName}` : "Order"}
        subtitle="Split it across suppliers, track what's received, and deliver"
        breadcrumbs={[{ label: "Dashboard", href: "/seller" }, { label: "Orders", href: "/seller/orders" }, { label: order?.product ?? "Order" }]}
      />
      {order ? (
        <OrderDetailView order={order} canSplit canStock supplierRequests={supplierRequests} />
      ) : (
        <Message
          severity="error"
          text={`Could not load this order${res?.status ? ` (HTTP ${res.status})` : ""}.`}
          className="w-full justify-content-start mb-3"
        />
      )}
    </>
  );
}
