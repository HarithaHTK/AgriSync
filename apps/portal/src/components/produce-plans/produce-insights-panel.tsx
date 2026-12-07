"use client";

import { Chart } from "primereact/chart";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Tag } from "primereact/tag";
import type { ProduceInsights, ProducePlanStatus, ProduceProductInsight } from "@/lib/types";
import { useChartTheme } from "../charts/use-chart-theme";
import { ChartCard } from "../dashboard/chart-card";
import { ProduceCharts } from "../dashboard/produce-charts";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { PLAN_STATUS_LABELS } from "./plan-utils";

const STATUSES: ProducePlanStatus[] = ["PLANNED", "PLANTED", "GROWING", "HARVESTED", "FAILED"];
const qty = (n: number, unit: string) => (n ? `${formatQty(n)} ${unit}` : "—");

/**
 * The supplier's Insights → Produce page: the dashboard's produce charts, plans by status, and a per-product table
 * (growing, sold ahead, not sold yet, on the market, harvested and yield, at risk, next harvest). All numbers come
 * from the backend (GET /api/produce-plans/insights).
 */
export function ProduceInsightsPanel({ insights }: { insights: ProduceInsights | null }) {
  const { palette, legend, base } = useChartTheme();
  const colors: Record<ProducePlanStatus, string> = {
    PLANNED: palette.muted,
    PLANTED: palette.lightBlue,
    GROWING: palette.yellow,
    HARVESTED: palette.green,
    FAILED: palette.red,
  };
  const products = insights?.products ?? [];
  const total = insights ? STATUSES.reduce((n, s) => n + insights.statuses[s], 0) : 0;

  return (
    <>
      <ProduceCharts insights={insights} href="/supplier/my-produce" linkLabel="Go to My produce" />
      {insights && products.length > 0 && (
        <div className="grid">
          <div className="col-12 lg:col-4">
            <ChartCard title="Plans by status" takeaway={`${total} plan${total === 1 ? "" : "s"} in all.`}>
              <Chart
                type="doughnut"
                data={{
                  labels: STATUSES.map((s) => PLAN_STATUS_LABELS[s]),
                  datasets: [{ data: STATUSES.map((s) => insights.statuses[s]), backgroundColor: STATUSES.map((s) => colors[s]), borderWidth: 0 }],
                }}
                options={{ ...base, cutout: "60%", plugins: { legend } }}
                style={{ height: "100%" }}
              />
            </ChartCard>
          </div>
          <div className="col-12 lg:col-8">
            <SectionCard title="By product" className="h-full">
              <DataTable value={products} dataKey="product" className="app-table" paginator={products.length > 8} rows={8} size="small">
                <Column header="Product" body={(p: ProduceProductInsight) => <span className="font-medium">{p.product}</span>} />
                <Column header="Growing" body={(p: ProduceProductInsight) => `${p.growing} of ${p.plans}`} />
                <Column header="To harvest" body={(p: ProduceProductInsight) => qty(p.expected, p.unit)} />
                <Column header="Sold ahead" body={(p: ProduceProductInsight) => qty(p.committed, p.unit)} />
                <Column header="Not sold yet" body={(p: ProduceProductInsight) => qty(p.uncommitted, p.unit)} />
                <Column header="On market" body={(p: ProduceProductInsight) => qty(p.onMarket, p.unit)} />
                <Column
                  header="Harvested"
                  body={(p: ProduceProductInsight) =>
                    p.harvested ? `${qty(p.harvestedQuantity, p.unit)}${p.yieldPct !== null ? ` (${p.yieldPct}%)` : ""}` : "—"
                  }
                />
                <Column header="Next harvest" body={(p: ProduceProductInsight) => (p.nextHarvest ? formatDue(p.nextHarvest) : "—")} />
                <Column
                  header="At risk"
                  body={(p: ProduceProductInsight) => (p.atRisk ? <Tag severity="danger" value={String(p.atRisk)} /> : "—")}
                />
              </DataTable>
              <small className="text-color-secondary">Harvested shows the yield against what those crops were expected to give.</small>
            </SectionCard>
          </div>
        </div>
      )}
    </>
  );
}
