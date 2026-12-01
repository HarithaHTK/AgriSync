import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Message } from "primereact/message";
import { OrderDetailView } from "@/components/orders/order-detail-view";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireSupplier } from "@/lib/session";
import type { SellerOrder } from "@/lib/types";

export const metadata: Metadata = { title: "Order · AgriSync Supplier" };

/** One direct order: mark it ready, then delivered. */
export default async function SupplierOrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSupplier();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const res = await backendFetch(`/api/orders/${id}`).catch(() => null);
  if (res?.status === 404) notFound();
  const order = res?.ok ? ((await res.json()) as SellerOrder) : null;

  return (
    <>
      <PageHeader
        title={order ? `${order.product} for ${order.buyer.firstName} ${order.buyer.lastName}` : "Order"}
        subtitle="Deliver it to the buyer"
        breadcrumbs={[{ label: "Dashboard", href: "/supplier" }, { label: "Orders", href: "/supplier/orders" }, { label: order?.product ?? "Order" }]}
      />
      {order ? (
        <OrderDetailView order={order} canSplit={false} />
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
