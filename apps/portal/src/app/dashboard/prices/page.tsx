import type { Metadata } from "next";
import { Message } from "primereact/message";
import { PageHeader } from "@/components/page-header";
import { PricesView } from "@/components/prices/prices-view";
import { backendFetch, requireBuyer } from "@/lib/session";
import type { Product, ProductPrice } from "@/lib/types";

export const metadata: Metadata = { title: "Prices · AgriSync" };

async function load<T>(path: string): Promise<{ data: T[]; status: number | null }> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? { data: (await res.json()) as T[], status: null } : { data: [], status: res?.status ?? 0 };
}

/** Each buyer/seller's daily unit-price log, filled from daily consumption and editable by hand. */
export default async function PricesPage() {
  await requireBuyer();
  const [prices, products] = await Promise.all([load<ProductPrice>("/api/prices"), load<Product>("/api/products")]);
  const failed = [prices, products].find((r) => r.status !== null);

  return (
    <>
      <PageHeader
        title="Prices"
        subtitle="Unit prices of your products, day by day"
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Prices" }]}
      />
      {failed && (
        <Message
          severity="error"
          text={`Could not load your prices${failed.status ? ` (HTTP ${failed.status})` : ""}.`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <PricesView prices={prices.data} products={products.data} />
    </>
  );
}
