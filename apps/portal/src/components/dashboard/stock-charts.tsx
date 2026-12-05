"use client";

import { Chart } from "primereact/chart";
import type { StockInsight } from "@/lib/types";
import { useChartTheme } from "../charts/use-chart-theme";
import { formatQty } from "../supply-demand/demand-utils";
import { ChartCard, DashboardSection, StatTile } from "./chart-card";

const label = (p: StockInsight) => `${p.product.length > 16 ? `${p.product.slice(0, 15)}…` : p.product} (${p.unit})`;

/** Stock at a glance: how each product's stock was used, wasted or is still on hand and coming, and where waste is worst. */
export function StockCharts({
  insights,
  href = "/dashboard/insights/stocks",
  viewer = "BUYER",
}: {
  insights: StockInsight[] | null;
  /** The full Stocks insights page. */
  href?: string;
  viewer?: "BUYER" | "SELLER";
}) {
  const { palette, legend, axis, base } = useChartTheme();

  if (!insights || insights.length === 0) {
    return (
      <DashboardSection
        title="Stocks"
        icon="pi pi-chart-bar"
        subtitle="How your stock is used, wasted and restocked"
        href={href}
        error={insights ? null : "Could not load your stock insights."}
      >
        <ChartCard
          title="Stocks"
          empty={
            viewer === "SELLER"
              ? "No stock recorded yet. Purchases and supplies you receive into My stocks show up here."
              : "No stock recorded yet. Lots you add under My stocks show up here."
          }
        >
          {null}
        </ChartCard>
      </DashboardSection>
    );
  }

  const top = [...insights].sort((a, b) => b.received + b.incomingAgreed + b.incomingPending - (a.received + a.incomingAgreed + a.incomingPending)).slice(0, 8);
  const wasteful = insights.filter((p) => p.wastePct > 0).sort((a, b) => b.wastePct - a.wastePct).slice(0, 8);
  const inStock = insights.filter((p) => p.inStock > 0).length;
  const lots = insights.reduce((n, p) => n + p.lots, 0);
  const incoming = insights.filter((p) => p.incomingAgreed + p.incomingPending > 0).length;
  const received = insights.reduce((n, p) => n + p.received, 0);
  const wasted = insights.reduce((n, p) => n + p.discarded + p.expired, 0);
  const overallWaste = received > 0 ? Math.round((wasted / received) * 1000) / 10 : 0;
  const series = [
    { label: "In stock", color: palette.green, value: (p: StockInsight) => p.inStock },
    { label: "Used", color: palette.blue, value: (p: StockInsight) => p.used },
    { label: "Wasted", color: palette.red, value: (p: StockInsight) => p.discarded + p.expired },
    { label: "Incoming", color: palette.lightBlue, value: (p: StockInsight) => p.incomingAgreed + p.incomingPending },
  ];

  return (
    <DashboardSection title="Stocks" icon="pi pi-chart-bar" subtitle="How your stock is used, wasted and restocked" href={href}>
      <div className="grid">
        <StatTile label="Products in stock" value={String(inStock)} note={`${insights.length} product${insights.length === 1 ? "" : "s"} · ${lots} lot${lots === 1 ? "" : "s"} recorded`} />
        <StatTile label="Products with stock coming" value={String(incoming)} note="Agreed or pending supplies" />
        <StatTile
          label="Waste rate"
          value={`${overallWaste}%`}
          tone={overallWaste >= 10 ? "danger" : overallWaste > 0 ? "warning" : "success"}
          note="Discarded or expired, of everything received"
        />
      </div>
      <div className="grid">
        <div className="col-12 lg:col-7">
          <ChartCard title="Stock by product" takeaway="What happened to what you received, and what's still coming. Each bar is in its product's unit.">
            <Chart
              type="bar"
              data={{
                labels: top.map(label),
                datasets: series.map((s) => ({ label: s.label, data: top.map(s.value), backgroundColor: s.color, borderRadius: 3 })),
              }}
              options={{
                ...base,
                indexAxis: "y",
                plugins: {
                  legend,
                  tooltip: {
                    callbacks: {
                      label: (c: { dataset: { label?: string }; dataIndex: number; raw: unknown }) => `${c.dataset.label}: ${formatQty(Number(c.raw))} ${top[c.dataIndex].unit}`,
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
            title="Waste by product"
            takeaway={wasteful[0] ? `${wasteful[0].product} wastes the most: ${wasteful[0].wastePct}% of what's received.` : undefined}
            empty={wasteful.length ? null : "No waste recorded. Nice."}
          >
            <Chart
              type="bar"
              data={{
                labels: wasteful.map(label),
                datasets: [{ label: "Wasted", data: wasteful.map((p) => p.wastePct), backgroundColor: palette.lightRed, borderRadius: 3 }],
              }}
              options={{
                ...base,
                indexAxis: "y",
                plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c: { raw: unknown }) => `${c.raw}% wasted` } } },
                scales: {
                  x: { ...axis, beginAtZero: true, ticks: { ...axis.ticks, callback: (v: string | number) => `${v}%` } },
                  y: { ...axis, grid: { display: false } },
                },
              }}
              style={{ height: "100%" }}
            />
          </ChartCard>
        </div>
      </div>
    </DashboardSection>
  );
}
