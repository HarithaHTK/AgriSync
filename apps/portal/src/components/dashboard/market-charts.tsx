"use client";

import { Chart } from "primereact/chart";
import type { MarketBalance, MarketInsights } from "@/lib/types";
import { useChartTheme } from "../charts/use-chart-theme";
import { BALANCE, q } from "../market/market-balance";
import { formatDue } from "../supply-demand/demand-utils";
import { ChartCard, DashboardSection, StatTile } from "./chart-card";

const STATUSES: MarketBalance[] = ["SHORT", "COVERED_LATER", "COVERED", "NO_DEMAND"];

/**
 * The market at a glance: what's needed against what's for sale and coming, how many products are short or covered,
 * and what arrives week by week. `href` is the full view: Insights → Market for buyers, the Market for sellers and suppliers.
 */
export function MarketCharts({ insights, href, linkLabel }: { insights: MarketInsights | null; href: string; linkLabel?: string }) {
  const { palette, legend, axis, base } = useChartTheme();
  const section = { title: "Market", icon: "pi pi-globe", subtitle: "What the market needs, what's for sale and what's coming", href, linkLabel };

  if (!insights || insights.products.length === 0) {
    return (
      <DashboardSection {...section} error={insights ? null : "Could not load market insights."}>
        <ChartCard title="Market" empty="Nothing on the market yet. Demand posts and offers show up here as people post them.">
          {null}
        </ChartCard>
      </DashboardSection>
    );
  }

  const { totals, products, weeks } = insights;
  const statusColor: Record<MarketBalance, string> = { SHORT: palette.red, COVERED_LATER: palette.yellow, COVERED: palette.green, NO_DEMAND: palette.lightBlue };
  const counts = STATUSES.map((s) => products.filter((p) => p.status === s).length);
  const demanded = products
    .filter((p) => p.needed > 0)
    .sort((a, b) => b.needed - a.needed)
    .slice(0, 8);
  // Weeks in the unit with the most volume, so different units are never added together.
  const mainUnit = [...totals.byUnit].sort((a, b) => b.needed + b.forSale + b.coming - (a.needed + a.forSale + a.coming))[0]?.unit;
  const inUnit = (lines: { unit: string; quantity: number }[]) => lines.filter((l) => l.unit === mainUnit).reduce((n, l) => n + l.quantity, 0);
  const comingByUnit = (pick: (u: (typeof totals.byUnit)[number]) => number) =>
    totals.byUnit.filter((u) => pick(u) > 0).map((u) => q(pick(u), u.unit)).join(" + ") || "—";

  return (
    <DashboardSection {...section}>
      <div className="grid">
        <StatTile label="Products in demand" value={String(totals.productsInDemand)} note={`${totals.demandPosts} open demand post${totals.demandPosts === 1 ? "" : "s"}`} />
        <StatTile
          label="Short of supply"
          value={String(totals.productsShort)}
          tone={totals.productsShort ? "danger" : "success"}
          note={totals.productsShort ? "Not enough even with what's coming" : "Every need is covered"}
        />
        <StatTile label="For sale now" value={String(totals.offersForSale)} note={`offer${totals.offersForSale === 1 ? "" : "s"} · ${comingByUnit((u) => u.forSale)}`} />
        <StatTile
          label="Coming to market"
          value={String(totals.offersComing)}
          note={totals.nextFrom ? `offer${totals.offersComing === 1 ? "" : "s"} · next from ${formatDue(totals.nextFrom, true)}` : "Nothing announced yet"}
        />
      </div>
      <div className="grid">
        <div className="col-12 lg:col-8">
          <ChartCard
            title="Demand vs supply"
            takeaway="The most-wanted products: what's needed, what's for sale now and what's coming. Each group is in its product's unit."
            empty={demanded.length ? null : "Nobody is asking for anything right now."}
          >
            <Chart
              type="bar"
              data={{
                labels: demanded.map((p) => `${p.product} (${p.unit})`),
                datasets: [
                  { label: "Needed", data: demanded.map((p) => p.needed), backgroundColor: palette.orange, borderRadius: 3 },
                  { label: "For sale now", data: demanded.map((p) => p.forSale), backgroundColor: palette.green, borderRadius: 3 },
                  { label: "Coming", data: demanded.map((p) => p.coming), backgroundColor: palette.lightBlue, borderRadius: 3 },
                ],
              }}
              options={{
                ...base,
                plugins: {
                  legend,
                  tooltip: { callbacks: { label: (c: { dataset: { label?: string }; dataIndex: number; raw: unknown }) => `${c.dataset.label}: ${q(Number(c.raw), demanded[c.dataIndex].unit)}` } },
                },
                scales: { x: { ...axis, grid: { display: false } }, y: { ...axis, beginAtZero: true } },
              }}
              style={{ height: "100%" }}
            />
          </ChartCard>
        </div>
        <div className="col-12 lg:col-4">
          <ChartCard
            title="Market balance"
            takeaway={`${counts[0]} short · ${counts[1]} covered later · ${counts[2]} covered · ${counts[3]} supply only.`}
          >
            <Chart
              type="doughnut"
              data={{
                labels: STATUSES.map((s) => BALANCE[s].label),
                datasets: [{ data: counts, backgroundColor: STATUSES.map((s) => statusColor[s]), borderWidth: 0 }],
              }}
              options={{
                ...base,
                cutout: "62%",
                plugins: { legend, tooltip: { callbacks: { label: (c: { label: string; raw: unknown }) => `${c.label}: ${c.raw} product${c.raw === 1 ? "" : "s"}` } } },
              }}
              style={{ height: "100%" }}
            />
          </ChartCard>
        </div>
        <div className="col-12">
          <ChartCard
            title="Coming vs needed, week by week"
            takeaway={mainUnit ? `In ${mainUnit}, the unit most of the market trades in. Needs already due count in this week.` : undefined}
            empty={mainUnit && weeks.length ? null : "Nothing coming or needed yet."}
            height="14rem"
          >
            <Chart
              type="bar"
              data={{
                labels: weeks.map((w) => formatDue(w.weekStart, true)),
                datasets: [
                  { label: `Coming (${mainUnit})`, data: weeks.map((w) => inUnit(w.coming)), backgroundColor: palette.lightBlue, borderRadius: 3 },
                  { label: `Needed (${mainUnit})`, data: weeks.map((w) => inUnit(w.needed)), backgroundColor: palette.orange, borderRadius: 3 },
                ],
              }}
              options={{
                ...base,
                plugins: { legend, tooltip: { callbacks: { label: (c: { dataset: { label?: string }; raw: unknown }) => `${c.dataset.label?.replace(/ \(.*\)$/, "")}: ${q(Number(c.raw), mainUnit ?? "")}` } } },
                scales: { x: { ...axis, grid: { display: false } }, y: { ...axis, beginAtZero: true } },
              }}
              style={{ height: "100%" }}
            />
          </ChartCard>
        </div>
      </div>
    </DashboardSection>
  );
}
