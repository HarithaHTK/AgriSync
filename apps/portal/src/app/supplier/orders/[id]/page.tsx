import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Message } from "primereact/message";
import { OrderDetailView } from "@/components/orders/order-detail-view";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireSupplier } from "@/lib/session";
import type { SellerOrder, SupplyRequest } from "@/lib/types";

export const metadata: Metadata = { title: "Order · AgriSync Supplier" };

/** One order: manage its status and the other suppliers it's split across. */
export default async function SupplierOrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSupplier();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [res, reqs] = await Promise.all([
    backendFetch(`/api/orders/${id}`).catch(() => null),
    backendFetch("/api/supply-requests").catch(() => null),
  ]);
  if (res?.status === 404) notFound();
  const order = res?.ok ? ((await res.json()) as SellerOrder) : null;
  // Other suppliers' requests on this order, from everything waiting on the supplier's decision.
  const supplierRequests = reqs?.ok ? ((await reqs.json()) as SupplyRequest[]).filter((r) => r.targetOrderId === id) : [];

  return (
    <>
      <PageHeader
        title={order ? `${order.product} for ${order.buyer.firstName} ${order.buyer.lastName}` : "Order"}
        subtitle="Split it across suppliers, track what's received, and deliver"
        breadcrumbs={[{ label: "Dashboard", href: "/supplier" }, { label: "Orders", href: "/supplier/orders" }, { label: order?.product ?? "Order" }]}
      />
      {order ? (
        <OrderDetailView order={order} canSplit supplierRequests={supplierRequests} />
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
