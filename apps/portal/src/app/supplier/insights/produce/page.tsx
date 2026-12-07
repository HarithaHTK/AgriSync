import type { Metadata } from "next";
import { InsightsBrief } from "@/components/insights/insights-brief";
import { PageHeader } from "@/components/page-header";
import { ProduceInsightsPanel } from "@/components/produce-plans/produce-insights-panel";
import { backendFetch, requireSupplier } from "@/lib/session";
import type { ProduceInsights } from "@/lib/types";

export const metadata: Metadata = { title: "Produce · AgriSync Supplier" };

/**
 * A quick read of the supplier's produce from their plans under My produce: what's growing, how much is sold ahead,
 * what's coming to harvest over the next 8 weeks, yields and crops at risk.
 */
export default async function SupplierProduceInsightsPage() {
  await requireSupplier();
  const res = await backendFetch("/api/produce-plans/insights").catch(() => null);
  const insights = res?.ok ? ((await res.json()) as ProduceInsights) : null;

  return (
    <>
      <PageHeader
        title="Produce"
        subtitle="What's growing, what's sold ahead, what's coming to harvest, yields and crops at risk"
        breadcrumbs={[{ label: "Dashboard", href: "/supplier" }, { label: "Produce" }]}
      />
      <InsightsBrief tab="produce" />
      <ProduceInsightsPanel insights={insights} />
    </>
  );
}
