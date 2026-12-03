import type { Metadata } from "next";
import { Message } from "primereact/message";
import { OrdersView } from "@/components/orders/orders-view";
import { PageHeader } from "@/components/page-header";
import { DealsTransfer } from "@/components/trade-transfer";
import { toFillRow } from "@/lib/trade-transfer";
import { backendFetch, requireBuyer } from "@/lib/session";
import type { SellerOrder } from "@/lib/types";

export const metadata: Metadata = { title: "Orders · AgriSync" };

/** Orders the buyer fills by selling extra stock. What they buy stays in Supply & demand. */
export default async function BuyerOrdersPage() {
  await requireBuyer();
  const res = await backendFetch("/api/orders").catch(() => null);
  const orders = res?.ok ? ((await res.json()) as SellerOrder[]) : [];

  return (
    <>
      <PageHeader
        title="Orders"
        subtitle="Extra stock you've sold and need to deliver"
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Orders" }]}
      />
      {!res?.ok && (
        <Message
          severity="error"
          text={`Could not load your orders${res?.status ? ` (HTTP ${res.status})` : ""}.`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <div className="flex justify-content-end gap-2 mb-2">
        <DealsTransfer kind="orders" title="Orders to fill" rows={orders.map(toFillRow)} />
      </div>
      <OrdersView orders={orders} basePath="/dashboard" canSplit={false} title="Orders to fill" />
    </>
  );
}
