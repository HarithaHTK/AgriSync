import type { Metadata } from "next";
import { Message } from "primereact/message";
import { OrdersView } from "@/components/orders/orders-view";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireSupplier } from "@/lib/session";
import type { SellerOrder } from "@/lib/types";

export const metadata: Metadata = { title: "Orders · AgriSync Supplier" };

/** Direct requests buyers accepted, which the supplier now delivers. */
export default async function SupplierOrdersPage() {
  await requireSupplier();
  const res = await backendFetch("/api/orders").catch(() => null);
  const orders = res?.ok ? ((await res.json()) as SellerOrder[]) : [];

  return (
    <>
      <PageHeader
        title="Orders"
        subtitle="Direct requests buyers accepted, through to delivery"
        breadcrumbs={[{ label: "Dashboard", href: "/supplier" }, { label: "Orders" }]}
      />
      {!res?.ok && (
        <Message
          severity="error"
          text={`Could not load your orders${res?.status ? ` (HTTP ${res.status})` : ""}.`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <OrdersView orders={orders} basePath="/supplier" canSplit={false} />
    </>
  );
}
