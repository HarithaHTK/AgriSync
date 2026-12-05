import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Message } from "primereact/message";
import { OrderDetailView } from "@/components/orders/order-detail-view";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireBuyer } from "@/lib/session";
import type { SellerOrder } from "@/lib/types";

export const metadata: Metadata = { title: "Order · AgriSync" };

/** One order the buyer is filling from extra stock: its status and delivery. Buyers don't split orders. */
export default async function BuyerOrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requireBuyer();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const res = await backendFetch(`/api/orders/${id}`).catch(() => null);
  if (res?.status === 404) notFound();
  const order = res?.ok ? ((await res.json()) as SellerOrder) : null;

  return (
    <>
      <PageHeader
        title={order ? `${order.product} for ${order.buyerName}` : "Order"}
        subtitle="Fill it from your stock, track it and deliver"
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Orders", href: "/dashboard/orders" }, { label: order?.product ?? "Order" }]}
      />
      {order ? (
        <OrderDetailView order={order} canSplit={false} canStock supplierRequests={[]} />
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
