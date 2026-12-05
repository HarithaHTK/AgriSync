import type { Metadata } from "next";
import { Message } from "primereact/message";
import { PageHeader } from "@/components/page-header";
import { ProductsView } from "@/components/products/products-view";
import { backendFetch, requireSupplier } from "@/lib/session";
import type { Product, ProductCategory } from "@/lib/types";

export const metadata: Metadata = { title: "Products · AgriSync Supplier" };

async function load<T>(path: string): Promise<{ data: T[]; status: number | null }> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? { data: (await res.json()) as T[], status: null } : { data: [], status: res?.status ?? 0 };
}

/** The supplier's own products and the categories they group them into. */
export default async function SupplierProductsPage() {
  await requireSupplier();
  const [products, categories] = await Promise.all([
    load<Product>("/api/products"),
    load<ProductCategory>("/api/product-categories"),
  ]);
  const failed = [products, categories].find((r) => r.status !== null);

  return (
    <>
      <PageHeader
        title="Products"
        subtitle="The products you buy and sell, grouped into your own categories"
        breadcrumbs={[{ label: "Dashboard", href: "/supplier" }, { label: "Products" }]}
      />
      {failed && (
        <Message
          severity="error"
          text={`Could not load your products${failed.status ? ` (HTTP ${failed.status})` : ""}.`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <ProductsView products={products.data} categories={categories.data} viewer="SUPPLIER" />
    </>
  );
}
