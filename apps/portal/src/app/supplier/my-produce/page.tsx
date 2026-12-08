import type { Metadata } from "next";
import { Message } from "primereact/message";
import { SellingBrief } from "@/components/assistant/selling-brief";
import { PageHeader } from "@/components/page-header";
import { ProducePlansView } from "@/components/produce-plans/produce-plans-view";
import { backendFetch, requireSupplier } from "@/lib/session";
import type { ProducePlan, Product } from "@/lib/types";

export const metadata: Metadata = { title: "My produce · AgriSync Supplier" };

async function load<T>(path: string): Promise<{ data: T[]; ok: boolean; status: number | null }> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? { data: (await res.json()) as T[], ok: true, status: null } : { data: [], ok: false, status: res?.status ?? null };
}

/**
 * The supplier's own produce: crops they plan to grow and where each is (planned, planted, growing, harvested, failed).
 * Plans can be sold before harvest; harvesting one puts it into My stocks.
 */
export default async function SupplierMyProducePage() {
  await requireSupplier();
  const [plans, products] = await Promise.all([load<ProducePlan>("/api/produce-plans"), load<Product>("/api/products")]);

  return (
    <>
      <PageHeader
        title="My produce"
        subtitle="Plan what you'll grow, keep each crop's status up to date, and sell it before you harvest"
        breadcrumbs={[{ label: "Dashboard", href: "/supplier" }, { label: "My produce" }]}
      />
      <SellingBrief page="produce" />
      {!plans.ok && (
        <Message
          severity="error"
          text={`Could not load your produce plans${plans.status ? ` (HTTP ${plans.status})` : ""}.`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <ProducePlansView plans={plans.data} products={products.data} />
    </>
  );
}
