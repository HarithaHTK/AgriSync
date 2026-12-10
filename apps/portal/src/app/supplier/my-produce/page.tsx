import type { Metadata } from "next";
import { Message } from "primereact/message";
import { SellingBrief } from "@/components/assistant/selling-brief";
import { PageHeader } from "@/components/page-header";
import { FarmLandsView } from "@/components/farm-lands/farm-lands-view";
import { MyProduceTabs } from "@/components/produce-plans/my-produce-tabs";
import { isGrowing, myProduceTabOf } from "@/components/produce-plans/plan-utils";
import { ProducePlansView } from "@/components/produce-plans/produce-plans-view";
import { backendFetch, requireSupplier } from "@/lib/session";
import type { FarmLand, LandRequest, ProducePlan, Product, UserLocation } from "@/lib/types";

export const metadata: Metadata = { title: "My produce · AgriSync Supplier" };

async function load<T>(path: string): Promise<{ data: T[]; ok: boolean; status: number | null }> {
  const res = await backendFetch(path).catch(() => null);
  return res?.ok ? { data: (await res.json()) as T[], ok: true, status: null } : { data: [], ok: false, status: res?.status ?? null };
}

/**
 * The supplier's own produce: crops they plan to grow and where each is (planned, planted, growing, harvested, failed).
 * Plans can be sold before harvest; harvesting one puts it into My stocks. Empty land can be listed for others to
 * request a crop on; accepting a request plans that crop on the land.
 */
export default async function SupplierMyProducePage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requireSupplier();
  const { tab } = await searchParams;
  const [plans, products, lands, landRequests, locations] = await Promise.all([
    load<ProducePlan>("/api/produce-plans"),
    load<Product>("/api/products"),
    load<FarmLand>("/api/farm-lands/mine"),
    load<LandRequest>("/api/land-requests"),
    load<UserLocation>("/api/locations"),
  ]);

  return (
    <>
      <PageHeader
        title="My produce"
        subtitle="Plan what you'll grow, keep each crop's status up to date, sell it before you harvest, or list empty land for others to request a crop on"
        breadcrumbs={[{ label: "Dashboard", href: "/supplier" }, { label: "My produce" }]}
      />
      <SellingBrief page="produce" />
      <MyProduceTabs
        initialTab={myProduceTabOf(tab)}
        growing={plans.data.filter(isGrowing).length}
        landRequests={landRequests.data.filter((r) => r.status === "PENDING").length}
        crops={
          <>
            {!plans.ok && (
              <Message
                severity="error"
                text={`Could not load your produce plans${plans.status ? ` (HTTP ${plans.status})` : ""}.`}
                className="w-full justify-content-start mb-3"
              />
            )}
            <ProducePlansView plans={plans.data} products={products.data} />
          </>
        }
        land={
          <>
            {!lands.ok && (
              <Message
                severity="error"
                text={`Could not load your land${lands.status ? ` (HTTP ${lands.status})` : ""}.`}
                className="w-full justify-content-start mb-3"
              />
            )}
            <FarmLandsView lands={lands.data} requests={landRequests.data} products={products.data} locations={locations.data} />
          </>
        }
      />
    </>
  );
}
