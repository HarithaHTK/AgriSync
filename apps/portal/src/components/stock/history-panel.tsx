"use client";

import { Dropdown } from "primereact/dropdown";
import { Tag } from "primereact/tag";
import { useMemo, useState } from "react";
import type { StockInsight, StockLot } from "@/lib/types";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { LotsTable } from "./lots-table";

const ALL = "__all";
const keyOf = (i: { productId: string | null; product: string }) => i.productId ?? `name:${i.product.toLowerCase()}`;

/** How each product's stock has behaved (shelf life, how fast it runs out, waste), and the lots that ran out. */
export function HistoryPanel({ insights, lots }: { insights: StockInsight[]; lots: StockLot[] }) {
  const [product, setProduct] = useState<string>(ALL);
  const options = useMemo(
    () => [{ label: "All products", value: ALL }, ...insights.map((i) => ({ label: i.product, value: keyOf(i) }))],
    [insights],
  );
  const shownInsights = product === ALL ? insights : insights.filter((i) => keyOf(i) === product);
  const shownLots = product === ALL ? lots : lots.filter((l) => keyOf(l) === product);

  return (
    <div className="flex flex-column gap-3">
      <div className="flex align-items-center gap-2">
        <label htmlFor="history-product" className="text-color-secondary">
          Product
        </label>
        <Dropdown inputId="history-product" value={product} options={options} onChange={(e) => setProduct(e.value as string)} filter className="w-full md:w-20rem" />
      </div>

      {shownInsights.length === 0 ? (
        <SectionCard title="How your stock behaves">
          <p className="m-0 text-color-secondary">No stock history yet. Lots appear here once supplies are delivered.</p>
        </SectionCard>
      ) : (
        <div className="grid">
          {shownInsights.map((i) => (
            <div key={keyOf(i) + i.unit} className="col-12 md:col-6 xl:col-4">
              <InsightCard insight={i} />
            </div>
          ))}
        </div>
      )}

      <LotsTable lots={shownLots} title="Used-up lots" emptyMessage="No lot has run out yet." />
    </div>
  );
}

function InsightCard({ insight: i }: { insight: StockInsight }) {
  const u = i.unit;
  const stats: [string, string, string?][] = [
    ["Received", `${formatQty(i.received)} ${u}`, `${i.lots} lot${i.lots === 1 ? "" : "s"}`],
    ["In stock", `${formatQty(i.inStock)} ${u}`],
    ["Used", `${formatQty(i.used)} ${u}`],
    ["Wasted", `${formatQty(i.discarded + i.expired)} ${u}`, `${i.wastePct}% of received`],
    ["Keeps good for", i.avgShelfLifeDays !== null ? `${i.avgShelfLifeDays} days` : "—", "average, stocked to best-before"],
    ["Runs out in", i.avgDaysToDeplete !== null ? `${i.avgDaysToDeplete} days` : "—", "average, for used-up lots"],
  ];
  return (
    <SectionCard
      title={
        <span className="flex align-items-center gap-2 flex-wrap">
          {i.product}
          {i.category && <Tag value={i.category} severity="secondary" />}
        </span>
      }
    >
      <div className="grid">
        {stats.map(([label, value, hint]) => (
          <div key={label} className="col-6 flex flex-column">
            <small className="text-color-secondary">{label}</small>
            <span className="font-semibold text-lg">{value}</span>
            {hint && <small className="text-color-secondary">{hint}</small>}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 mt-2">
        {i.incomingAgreed > 0 && <Tag severity="info" value={`${formatQty(i.incomingAgreed)} ${u} agreed to come`} />}
        {i.incomingPending > 0 && <Tag severity="secondary" value={`${formatQty(i.incomingPending)} ${u} pending`} />}
        {i.expired > 0 && <Tag severity="danger" value={`${formatQty(i.expired)} ${u} past best-before`} />}
        {i.lastStockedAt && <small className="text-color-secondary align-self-center">Last stocked {formatDue(i.lastStockedAt, true)}</small>}
      </div>
    </SectionCard>
  );
}
