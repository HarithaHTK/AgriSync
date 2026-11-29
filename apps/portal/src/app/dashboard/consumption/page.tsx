import type { Metadata } from "next";
import { Message } from "primereact/message";
import { ConsumptionView } from "@/components/consumption/consumption-view";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireBuyer } from "@/lib/session";
import { CONSUMPTION_PERIODS, type ConsumptionPeriod, type ConsumptionRow, type Product, type Supply } from "@/lib/types";

export const metadata: Metadata = { title: "Consumption · AgriSync" };

/** Buyers/sellers record what they used per day, week or month; the backend calculates rollups. */
export default async function ConsumptionPage() {
  await requireBuyer();

  const [results, products, supplies] = await Promise.all([
    Promise.all(
      CONSUMPTION_PERIODS.map(async (period) => {
        const res = await backendFetch(`/api/consumption?period=${period}`).catch(() => null);
        const rows: ConsumptionRow[] = res?.ok ? await res.json() : [];
        return { period, rows, status: res?.ok ? null : (res?.status ?? 0) };
      }),
    ),
    backendFetch("/api/products")
      .then(async (res) => (res.ok ? ((await res.json()) as Product[]) : []))
      .catch(() => [] as Product[]),
    // For the supply breakdown in each record's details; the page still works without it.
    backendFetch("/api/supplies")
      .then(async (res) => (res.ok ? ((await res.json()) as Supply[]) : []))
      .catch(() => [] as Supply[]),
  ]);
  const rows = Object.fromEntries(results.map((r) => [r.period, r.rows])) as Record<ConsumptionPeriod, ConsumptionRow[]>;
  const failed = results.find((r) => r.status !== null);

  return (
    <>
      <PageHeader
        title="Consumption"
        subtitle="Record the agri products you use and what you spend on them"
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Consumption" }]}
      />
      {failed && (
        <Message
          severity="error"
          text={`Could not load consumption records${failed.status ? ` (HTTP ${failed.status})` : ""}.`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <ConsumptionView rows={rows} products={products} supplies={supplies} />
    </>
  );
}
