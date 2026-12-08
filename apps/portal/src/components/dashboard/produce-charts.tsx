"use client";

import { Chart } from "primereact/chart";
import type { ProduceInsights, ProduceProductInsight } from "@/lib/types";
import { useChartTheme } from "../charts/use-chart-theme";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { ChartCard, DashboardSection, StatTile } from "./chart-card";

const label = (p: { product: string; unit: string }) => `${p.product.length > 16 ? `${p.product.slice(0, 15)}…` : p.product} (${p.unit})`;
const OUTLOOK_PRODUCTS = 5;

/**
 * A supplier's produce at a glance (from GET /api/produce-plans/insights): crops growing and at risk, how much of each
 * coming harvest is sold ahead, and what comes to harvest over the next 8 weeks.
 */
export function ProduceCharts({
  insights,
  href = "/supplier/insights/produce",
  linkLabel,
}: {
  insights: ProduceInsights | null;
  /** The full Produce insights page. */
  href?: string;
  linkLabel?: string;
}) {
  const { palette, legend, axis, base } = useChartTheme();
  const section = { title: "Produce", icon: "pi pi-sun", subtitle: "What you're growing, what's sold ahead and what's coming to harvest", href, linkLabel };

  if (!insights || insights.products.length === 0) {
    return (
      <DashboardSection {...section} error={insights ? null : "Could not load your produce insights."}>
        <ChartCard title="Produce" empty="No produce planned yet. Crops you plan under My produce show up here.">
          {null}
        </ChartCard>
      </DashboardSection>
    );
  }

  const { products, outlook, statuses } = insights;
  const growing = statuses.PLANNED + statuses.PLANTED + statuses.GROWING;
  const atRisk = products.reduce((n, p) => n + p.atRisk, 0);
  const next = products.filter((p) => p.nextHarvest).sort((a, b) => a.nextHarvest!.localeCompare(b.nextHarvest!))[0];
  const pipeline = products.filter((p) => p.expected > 0 || p.harvestedQuantity > 0).slice(0, 8);
  const series = [
    { label: "Sold ahead", color: palette.green, value: (p: ProduceProductInsight) => p.committed },
    { label: "Not sold yet", color: palette.yellow, value: (p: ProduceProductInsight) => p.uncommitted },
    { label: "Harvested", color: palette.blue, value: (p: ProduceProductInsight) => p.harvestedQuantity },
  ];

  // The outlook stacks the products with the most coming, each in its own unit.
  const coming = new Map<string, { product: string; unit: string; total: number }>();
  for (const w of outlook)
    for (const i of w.items) {
      const key = `${i.product}\u0000${i.unit}`;
      const c = coming.get(key) ?? { product: i.product, unit: i.unit, total: 0 };
      c.total += i.expected;
      coming.set(key, c);
    }
  const outlookProducts = [...coming.values()].sort((a, b) => b.total - a.total).slice(0, OUTLOOK_PRODUCTS);
  const colors = [palette.green, palette.blue, palette.orange, palette.teal, palette.indigo];
  const busiest = [...outlook].sort((a, b) => b.items.length - a.items.length)[0];

  return (
    <DashboardSection {...section}>
      <div className="grid">
        <StatTile label="Crops growing" value={String(growing)} note={`${products.length} product${products.length === 1 ? "" : "s"} · ${statuses.HARVESTED} harvested`} />
        <StatTile
          label="Crops at risk"
          value={String(atRisk)}
          tone={atRisk > 0 ? "danger" : "success"}
          note={statuses.FAILED ? `${statuses.FAILED} failed` : "Failed or harvested short of what was sold"}
        />
        <StatTile
          label="Next harvest"
          value={next ? formatDue(next.nextHarvest!) : "—"}
          note={next ? `${next.product}: ${formatQty(next.expected)} ${next.unit} still to harvest` : "Nothing planned to harvest"}
        />
      </div>
      <div className="grid">
        <div className="col-12 lg:col-7">
          <ChartCard
            title="Harvest pipeline by product"
            takeaway="How much of each crop still to harvest is sold ahead, and what's harvested so far. Each bar is in its product's unit."
            empty={pipeline.length ? null : "No crops to show yet."}
          >
            <Chart
              type="bar"
              data={{
                labels: pipeline.map(label),
                datasets: series.map((s) => ({ label: s.label, data: pipeline.map(s.value), backgroundColor: s.color, borderRadius: 3 })),
              }}
              options={{
                ...base,
                indexAxis: "y",
                plugins: {
                  legend,
                  tooltip: {
                    callbacks: {
                      label: (c: { dataset: { label?: string }; dataIndex: number; raw: unknown }) =>
                        `${c.dataset.label}: ${formatQty(Number(c.raw))} ${pipeline[c.dataIndex].unit}`,
                    },
                  },
                },
                scales: { x: { ...axis, stacked: true }, y: { ...axis, stacked: true, grid: { display: false } } },
              }}
              style={{ height: "100%" }}
            />
          </ChartCard>
        </div>
        <div className="col-12 lg:col-5">
          <ChartCard
            title="8-week harvest outlook"
            takeaway={
              busiest?.items.length
                ? `Busiest week starts ${formatDue(busiest.weekStart)}. Each product is in its own unit.`
                : undefined
            }
            empty={outlookProducts.length ? null : "No harvests in the next 8 weeks."}
          >
            <Chart
              type="bar"
              data={{
                labels: outlook.map((w) => formatDue(w.weekStart)),
                datasets: outlookProducts.map((p, i) => ({
                  label: label(p),
                  data: outlook.map((w) => w.items.find((it) => it.product === p.product && it.unit === p.unit)?.expected ?? 0),
                  backgroundColor: colors[i % colors.length],
                  borderRadius: 3,
                })),
              }}
              options={{
                ...base,
                plugins: {
                  legend,
                  tooltip: {
                    callbacks: {
                      label: (c: { datasetIndex: number; raw: unknown }) =>
                        `${outlookProducts[c.datasetIndex].product}: ${formatQty(Number(c.raw))} ${outlookProducts[c.datasetIndex].unit}`,
                    },
                  },
                },
                scales: { x: { ...axis, stacked: true, grid: { display: false } }, y: { ...axis, stacked: true, beginAtZero: true } },
              }}
              style={{ height: "100%" }}
            />
          </ChartCard>
        </div>
      </div>
    </DashboardSection>
  );
}
