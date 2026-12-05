"use client";

import { Chart } from "primereact/chart";
import { formatLkr, type SellerOrder, type StockFinance } from "@/lib/types";
import { roundMoney, summarizeSales } from "../insights/sales-summary";
import { useChartTheme } from "../charts/use-chart-theme";
import { ChartCard, DashboardSection, StatTile } from "./chart-card";

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);
const short = (s: string, n = 18) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * Business at a glance: what's been paid, earned and lost, where the money went and which products take the most.
 * Sellers (`orders`) also get their sales up top: delivered sales, cost, margin and open orders.
 */
export function BusinessCharts({
  finance,
  href = "/dashboard/insights/business",
  viewer = "BUYER",
  orders,
}: {
  finance: StockFinance | null;
  /** The full Business insights page. */
  href?: string;
  viewer?: "BUYER" | "SELLER";
  /** Sellers: their orders, for the sales tiles. */
  orders?: SellerOrder[] | null;
}) {
  const { palette, legend, axis, base } = useChartTheme();
  const buckets = [
    { cost: "inStockValue", label: "In stock", color: palette.green },
    { cost: "usedCost", label: "Used", color: palette.blue },
    { cost: "onMarketCost", label: "On market", color: palette.yellow },
    { cost: "soldCost", label: "Sold", color: palette.teal },
    { cost: "wasteCost", label: "Wasted", color: palette.red },
  ] as const;

  const empty = finance && finance.lots.length === 0 && finance.incoming.length === 0;

  return (
    <DashboardSection
      title="Business"
      icon="pi pi-chart-line"
      subtitle={viewer === "SELLER" ? "What your orders earn, what you've paid for stock and what was lost" : "What you've paid for stock, what it earned and what was lost"}
      href={href}
      error={finance ? null : "Could not load your business insights."}
    >
      {orders !== undefined && <SalesTiles orders={orders} />}
      {finance && empty && (
        <ChartCard
          title={viewer === "SELLER" ? "Stock" : "Business"}
          empty={
            viewer === "SELLER"
              ? "No stock yet. Once you buy stock or receive supplies, what it costs, earns and wastes shows up here."
              : "No stock yet. Once supplies are accepted, what they cost, earn and waste shows up here."
          }
        >
          {null}
        </ChartCard>
      )}
      {finance && !empty && <BusinessBody finance={finance} buckets={buckets} palette={palette} legend={legend} axis={axis} base={base} />}
    </DashboardSection>
  );
}

/** A seller's sales from their orders: delivered sales, cost, margin and open orders. */
function SalesTiles({ orders }: { orders: SellerOrder[] | null }) {
  if (!orders) return <small className="block mb-3" style={{ color: "var(--red-500)" }}>Could not load your orders.</small>;
  const { count, delivered, open, uncovered, marginPct } = summarizeSales(orders);
  if (count === 0) {
    return (
      <div className="grid">
        <StatTile label="Sales" value={formatLkr(0)} note="No orders yet. They appear once a selling request is accepted, on the market or off it." />
      </div>
    );
  }
  return (
    <div className="grid">
      <StatTile label="Delivered sales" value={formatLkr(roundMoney(delivered.revenue))} note={`${delivered.orders} order${delivered.orders === 1 ? "" : "s"} delivered`} />
      <StatTile
        label="Cost of those sales"
        value={formatLkr(roundMoney(delivered.cost))}
        note={delivered.costIncomplete ? "Some suppliers have no price yet" : "Supplier pieces and stock from your lots"}
      />
      <StatTile
        label="Margin"
        value={formatLkr(roundMoney(delivered.margin))}
        tone={delivered.margin > 0 ? "success" : delivered.margin < 0 ? "danger" : undefined}
        note={delivered.revenue ? `${marginPct}% of sales` : "Nothing delivered yet"}
      />
      <StatTile
        label="Open orders"
        value={formatLkr(roundMoney(open.revenue))}
        tone={uncovered ? "warning" : undefined}
        note={`${open.orders} to deliver${uncovered ? ` · ${uncovered} not fully covered` : ""}`}
      />
    </div>
  );
}

function BusinessBody({
  finance,
  buckets,
  palette,
  legend,
  axis,
  base,
}: {
  finance: StockFinance;
  buckets: readonly { cost: "inStockValue" | "usedCost" | "onMarketCost" | "soldCost" | "wasteCost"; label: string; color: string }[];
} & ReturnType<typeof useChartTheme>) {
  const { totals } = finance;
  const toPay = totals.toPayAgreed + totals.toPayPending;
  const top = [...finance.byProduct].sort((a, b) => b.paid - a.paid).slice(0, 8);
  const lkrTooltip = { callbacks: { label: (c: { dataset: { label?: string }; label: string; raw: unknown }) => `${c.dataset.label ?? c.label}: ${formatLkr(Number(c.raw))}` } };

  return (
    <>
      <div className="grid">
        <StatTile label="Paid for stock" value={formatLkr(totals.paid)} note={`${formatLkr(totals.inStockValue)} still in stock`} />
        <StatTile label="Earned on the market" value={formatLkr(totals.revenue)} note={`${formatLkr(totals.soldCost)} of stock sold`} />
        <StatTile
          label="Market profit"
          value={formatLkr(totals.marketProfit)}
          tone={totals.marketProfit > 0 ? "success" : totals.marketProfit < 0 ? "danger" : undefined}
          note="Earned minus what the sold stock cost"
        />
        <StatTile label="Lost to waste" value={formatLkr(totals.wasteCost)} tone={totals.wasteCost > 0 ? "danger" : undefined} note={`${pct(totals.wasteCost, totals.paid)}% of what you paid`} />
        <StatTile label="To pay for incoming" value={formatLkr(toPay)} note={`${formatLkr(totals.toPayAgreed)} agreed · ${formatLkr(totals.toPayPending)} pending`} />
      </div>
      <div className="grid">
        <div className="col-12 lg:col-5">
          <ChartCard
            title="Where the money went"
            takeaway={`${pct(totals.usedCost + totals.soldCost, totals.paid)}% used or sold, ${pct(totals.wasteCost, totals.paid)}% wasted.`}
            empty={totals.paid > 0 ? null : "Nothing paid for yet."}
          >
            <Chart
              type="doughnut"
              data={{
                labels: buckets.map((b) => b.label),
                datasets: [{ data: buckets.map((b) => totals[b.cost]), backgroundColor: buckets.map((b) => b.color), borderWidth: 0 }],
              }}
              options={{ ...base, cutout: "62%", plugins: { legend, tooltip: lkrTooltip } }}
              style={{ height: "100%" }}
            />
          </ChartCard>
        </div>
        <div className="col-12 lg:col-7">
          <ChartCard
            title="Top products by spend"
            takeaway={top[0] ? `${top[0].product} takes the most: ${formatLkr(top[0].paid)} (${pct(top[0].paid, totals.paid)}%).` : undefined}
            empty={top.length ? null : "No products yet."}
          >
            <Chart
              type="bar"
              data={{
                labels: top.map((p) => short(p.product)),
                datasets: buckets.map((b) => ({ label: b.label, data: top.map((p) => p[b.cost]), backgroundColor: b.color, borderRadius: 3 })),
              }}
              options={{
                ...base,
                indexAxis: "y",
                plugins: { legend, tooltip: lkrTooltip },
                scales: {
                  x: { ...axis, stacked: true, ticks: { ...axis.ticks, callback: (v: string | number) => formatLkr(Number(v)) } },
                  y: { ...axis, stacked: true, grid: { display: false } },
                },
              }}
              style={{ height: "100%" }}
            />
          </ChartCard>
        </div>
      </div>
    </>
  );
}
