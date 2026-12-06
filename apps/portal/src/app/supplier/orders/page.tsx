import type { Metadata } from "next";
import { Message } from "primereact/message";
import { SellingBrief } from "@/components/assistant/selling-brief";
import { orderTabOf } from "@/components/orders/order-utils";
import { OrdersTabs } from "@/components/orders/orders-tabs";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireSupplier } from "@/lib/session";
import type { OfferRequest, Product, SellerOrder, Trader } from "@/lib/types";

export const metadata: Metadata = { title: "Orders · AgriSync Supplier" };

async function load<T>(path: string): Promise<{ data: T[]; ok: boolean; status: number | null }> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? { data: (await res.json()) as T[], ok: true, status: null } : { data: [], ok: false, status: res?.status ?? null };
}

/**
 * The supplier's orders, in two tabs: orders to fill (requests buyers accepted, filled from their own produce and stock or
 * other suppliers) and orders they placed (stock bought from sellers and other suppliers, for an order or their own stock).
 */
export default async function SupplierOrdersPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requireSupplier();
  const { tab: raw } = await searchParams;
  const [orders, requests, traders, products] = await Promise.all([
    load<SellerOrder>("/api/orders"),
    load<OfferRequest>("/api/offer-requests/mine"),
    load<Trader>("/api/traders"),
    load<Product>("/api/products"),
  ]);
  const failed = [
    !orders.ok && `orders to fill${orders.status ? ` (HTTP ${orders.status})` : ""}`,
    !requests.ok && `orders you placed${requests.status ? ` (HTTP ${requests.status})` : ""}`,
  ].filter(Boolean);

  return (
    <>
      <PageHeader
        title="Orders"
        subtitle="Orders you're filling for buyers, and orders you've placed with sellers and other suppliers"
        breadcrumbs={[{ label: "Dashboard", href: "/supplier" }, { label: "Orders" }]}
      />
      <SellingBrief page="orders" />
      {failed.length > 0 && (
        <Message severity="error" text={`Could not load your ${failed.join(" or ")}.`} className="w-full justify-content-start mb-3" />
      )}
      <OrdersTabs
        basePath="/supplier"
        initialTab={orderTabOf(raw)}
        orders={orders.data}
        placed={requests.data.filter((r) => r.status === "ACCEPTED")}
        traders={traders.data}
        products={products.data}
      />
    </>
  );
}
