"use client";

import Link from "next/link";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Message } from "primereact/message";
import { Tag } from "primereact/tag";
import type { ReactNode } from "react";
import type { StockInsight, StockLot, StockLotState, StockQuality, Viewer } from "@/lib/types";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { daysLeftLabel, QUALITY_LABELS, STATE_LABELS, STATE_SEVERITY, type StockTab } from "./stock-utils";


/** Lot states that need the buyer to act, most urgent first, and the My stocks tab where they act on them. */
const ATTENTION: { state: StockLotState; tab: StockTab; action: string }[] = [
  { state: "EXPIRED", tab: "extra", action: "Move to waste" },
  { state: "AWAITING_INSPECTION", tab: "in-stock", action: "Record check" },
  { state: "EXPIRING", tab: "in-stock", action: "Use soon" },
  { state: "EXTRA", tab: "extra", action: "Sell" },
];

/** In-stock lots by state, in the order of the health bar. */
const STATE_PARTS: { state: StockLotState; color: string }[] = [
  { state: "FRESH", color: "var(--green-500)" },
  { state: "EXPIRING", color: "var(--yellow-500)" },
  { state: "EXTRA", color: "var(--blue-500)" },
  { state: "AWAITING_INSPECTION", color: "var(--gray-400)" },
  { state: "EXPIRED", color: "var(--red-500)" },
];

const QUALITY_PARTS: { quality: StockQuality | null; label: string; color: string }[] = [
  { quality: "EXCELLENT", label: QUALITY_LABELS.EXCELLENT, color: "var(--green-600)" },
  { quality: "GOOD", label: QUALITY_LABELS.GOOD, color: "var(--teal-400)" },
  { quality: "FAIR", label: QUALITY_LABELS.FAIR, color: "var(--yellow-500)" },
  { quality: "POOR", label: QUALITY_LABELS.POOR, color: "var(--red-500)" },
  { quality: null, label: "Not checked", color: "var(--gray-400)" },
];

/** Where each product's received stock went, in the order of its bar. */
const FLOW_PARTS = [
  { key: "inStock", label: "In stock", color: "var(--green-500)" },
  { key: "used", label: "Used", color: "var(--blue-500)" },
  { key: "discarded", label: "Discarded", color: "var(--orange-500)" },
  { key: "expired", label: "Past best-before", color: "var(--red-500)" },
] as const satisfies readonly { key: keyof StockInsight; label: string; color: string }[];

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

/** Sums quantities per unit: "750 kg + 20 units", or "—" when there's nothing. */
function perUnit<T>(rows: T[], qty: (r: T) => number, unit: (r: T) => string): string {
  const totals = new Map<string, number>();
  for (const r of rows) if (qty(r)) totals.set(unit(r), (totals.get(unit(r)) ?? 0) + qty(r));
  return totals.size ? [...totals].map(([u, n]) => `${formatQty(Math.round(n * 1000) / 1000)} ${u}`).join(" + ") : "—";
}

/**
 * Insights → Stocks: a quick read of what's recorded under My stocks. Tiles up top (each opens the matching My
 * stocks tab), the lots that need attention, the health of what's in stock, then how each product behaves.
 */
export function StockInsightsPanel({
  insights,
  lots,
  stockHref = "/dashboard/produce",
  viewer = "BUYER",
}: {
  insights: StockInsight[];
  lots: StockLot[];
  /** The portal's My stocks page. */
  stockHref?: string;
  viewer?: Viewer;
}) {
  // Sellers' and suppliers' My stocks has no Extra tab: extra and expired lots are handled from In stock.
  const tabHref = (tab: StockTab) => `${stockHref}?tab=${viewer !== "BUYER" && tab === "extra" ? "in-stock" : tab}`;
  if (insights.length === 0 && lots.length === 0) {
    return (
      <Message
        severity="info"
        text={
          viewer !== "BUYER"
            ? "No stock yet. Once you receive purchases, order pieces or stock-demand supplies into stock, their lots and how they behave show up here."
            : "No stock yet. Once supplies are marked Supplied under Supply & demand, their lots and how they behave show up here."
        }
        className="w-full justify-content-start"
      />
    );
  }

  const count = (state: StockLotState) => lots.filter((l) => l.state === state).length;
  const received = insights.reduce((n, i) => n + i.received, 0);
  const wasted = insights.reduce((n, i) => n + i.discarded + i.expired, 0);
  const wasteRate = pct(wasted, received);
  const attention = lots
    .filter((l) => ATTENTION.some((a) => a.state === l.state))
    .sort(
      (a, b) =>
        ATTENTION.findIndex((x) => x.state === a.state) - ATTENTION.findIndex((x) => x.state === b.state) ||
        (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity),
    );

  return (
    <div className="flex flex-column gap-3">
      <div className="grid">
        <Kpi
          icon="pi pi-box"
          label="Lots in stock"
          value={String(lots.length)}
          note={perUnit(lots, (l) => l.remaining, (l) => l.unit)}
          href={tabHref("in-stock")}
        />
        <Kpi
          icon="pi pi-exclamation-triangle"
          label="Need attention"
          value={String(count("AWAITING_INSPECTION") + count("EXPIRED"))}
          tone={count("EXPIRED") ? "danger" : count("AWAITING_INSPECTION") ? "warning" : undefined}
          note={`${count("AWAITING_INSPECTION")} awaiting a check · ${count("EXPIRED")} past best-before`}
          href={tabHref("in-stock")}
        />
        <Kpi
          icon="pi pi-clock"
          label="Use or sell soon"
          value={String(count("EXPIRING") + count("EXTRA"))}
          tone={count("EXPIRING") ? "warning" : undefined}
          note={`${count("EXPIRING")} near best-before · ${count("EXTRA")} extra to sell`}
          href={tabHref("extra")}
        />
        <Kpi
          icon="pi pi-trash"
          label="Waste rate"
          value={`${wasteRate}%`}
          tone={wasteRate >= 25 ? "danger" : wasteRate >= 10 ? "warning" : undefined}
          note={`${perUnit(insights, (i) => i.discarded + i.expired, (i) => i.unit)} of ${perUnit(insights, (i) => i.received, (i) => i.unit)} received`}
          href={tabHref("waste")}
        />
        <Kpi
          icon="pi pi-truck"
          label="Coming in"
          value={perUnit(insights, (i) => i.incomingAgreed + i.incomingPending, (i) => i.unit)}
          note={`${perUnit(insights, (i) => i.incomingAgreed, (i) => i.unit)} agreed · ${perUnit(insights, (i) => i.incomingPending, (i) => i.unit)} pending`}
          href={tabHref("incoming")}
        />
      </div>

      <SectionCard title={`Needs attention (${attention.length})`} flush>
        {attention.length === 0 ? (
          <div className="p-4">
            <Message severity="success" text="Nothing needs attention: every lot in stock is checked and within best-before." className="w-full justify-content-start" />
          </div>
        ) : (
          <DataTable value={attention} dataKey="id" className="app-table" scrollable paginator={attention.length > 10} rows={10}>
            <Column
              header="Lot"
              body={(l: StockLot) => (
                <div className="flex flex-column">
                  <span className="font-medium white-space-nowrap">{l.code}</span>
                  <small className="text-color-secondary">
                    {l.product} · {l.supplierName}
                  </small>
                </div>
              )}
            />
            <Column header="Remaining" body={(l: StockLot) => <span className="white-space-nowrap">{`${formatQty(l.remaining)} ${l.unit}`}</span>} />
            <Column header="State" body={(l: StockLot) => <Tag value={STATE_LABELS[l.state]} severity={STATE_SEVERITY[l.state]} />} />
            <Column
              header="Best-before"
              body={(l: StockLot) =>
                l.bestBefore ? (
                  <div className="flex flex-column white-space-nowrap">
                    <span>{formatDue(l.bestBefore, true)}</span>
                    <small className="text-color-secondary">{daysLeftLabel(l.daysLeft)}</small>
                  </div>
                ) : (
                  <span className="text-color-secondary">Not checked</span>
                )
              }
            />
            <Column
              header=""
              body={(l: StockLot) => {
                const a = ATTENTION.find((x) => x.state === l.state)!;
                return (
                  <Link href={tabHref(a.tab)}>
                    <Button type="button" label={a.action} icon="pi pi-arrow-right" iconPos="right" text size="small" />
                  </Link>
                );
              }}
            />
          </DataTable>
        )}
      </SectionCard>

      {lots.length > 0 && (
        <SectionCard title="Stock health">
          <div className="grid">
            <div className="col-12 lg:col-6">
              <h3 className="mt-0 mb-2 text-base font-medium">By state · {lots.length} lots</h3>
              <SplitBar parts={STATE_PARTS.map((p) => ({ label: STATE_LABELS[p.state], color: p.color, value: count(p.state) }))} />
              <Legend
                parts={STATE_PARTS.map((p) => ({ label: STATE_LABELS[p.state], color: p.color, value: count(p.state) }))}
                format={(n) => `${n} lot${n === 1 ? "" : "s"}`}
              />
            </div>
            <div className="col-12 lg:col-6">
              <h3 className="mt-0 mb-2 text-base font-medium">By quality · lots</h3>
              <SplitBar parts={QUALITY_PARTS.map((p) => ({ label: p.label, color: p.color, value: lots.filter((l) => l.quality === p.quality).length }))} />
              <Legend
                parts={QUALITY_PARTS.map((p) => ({ label: p.label, color: p.color, value: lots.filter((l) => l.quality === p.quality).length }))}
                format={(n) => `${n} lot${n === 1 ? "" : "s"}`}
              />
            </div>
          </div>
        </SectionCard>
      )}

      <SectionCard title="By product" flush>
        <div className="px-4 pt-3 flex gap-3 flex-wrap">
          {FLOW_PARTS.map((p) => (
            <span key={p.key} className="flex align-items-center gap-2 text-color-secondary">
              <span className="split-swatch" style={{ background: p.color }} />
              {p.label}
            </span>
          ))}
        </div>
        <DataTable value={insights} dataKey={(i: StockInsight) => `${i.productId ?? i.product}|${i.unit}`} className="app-table mt-2" scrollable emptyMessage="No lots received yet.">
          <Column
            header="Product"
            body={(i: StockInsight) => (
              <div className="flex flex-column">
                <span className="font-medium">{i.product}</span>
                <small className="text-color-secondary">{i.category ?? "Uncategorized"}</small>
              </div>
            )}
          />
          <Column header="Lots" field="lots" />
          <Column header="Received" body={(i: StockInsight) => <span className="white-space-nowrap">{`${formatQty(i.received)} ${i.unit}`}</span>} />
          <Column
            header="Where it went"
            style={{ minWidth: "11rem" }}
            body={(i: StockInsight) => (
              <div className="flex flex-column gap-1">
                <SplitBar parts={FLOW_PARTS.map((p) => ({ label: p.label, color: p.color, value: i[p.key], unit: i.unit }))} />
                <small className="text-color-secondary white-space-nowrap">
                  {formatQty(i.inStock)} in stock · {formatQty(i.used)} used
                </small>
              </div>
            )}
          />
          <Column
            header="Waste"
            body={(i: StockInsight) =>
              i.received ? <Tag value={`${i.wastePct}%`} severity={i.wastePct >= 25 ? "danger" : i.wastePct >= 10 ? "warning" : "success"} /> : "—"
            }
          />
          <Column header="Avg shelf life" body={(i: StockInsight) => days(i.avgShelfLifeDays)} />
          <Column header="Avg time to run out" body={(i: StockInsight) => days(i.avgDaysToDeplete)} />
          <Column
            header="Coming in"
            body={(i: StockInsight) =>
              i.incomingAgreed + i.incomingPending ? (
                <div className="flex flex-column white-space-nowrap">
                  <span>{`${formatQty(i.incomingAgreed + i.incomingPending)} ${i.unit}`}</span>
                  <small className="text-color-secondary">
                    {formatQty(i.incomingAgreed)} agreed · {formatQty(i.incomingPending)} pending
                  </small>
                </div>
              ) : (
                <span className="text-color-secondary">—</span>
              )
            }
          />
          <Column header="Last stocked" body={(i: StockInsight) => (i.lastStockedAt ? <span className="white-space-nowrap">{formatDue(i.lastStockedAt, true)}</span> : "—")} />
        </DataTable>
      </SectionCard>
    </div>
  );
}

const days = (n: number | null) => (n === null ? <span className="text-color-secondary">—</span> : `${n} day${n === 1 ? "" : "s"}`);

function Kpi({ icon, label, value, note, tone, href }: { icon: string; label: string; value: string; note: ReactNode; tone?: "warning" | "danger"; href: string }) {
  return (
    <div className="col-12 sm:col-6 xl:col">
      <div className="section-card h-full p-3 flex flex-column">
        <div className="flex align-items-center justify-content-between gap-2 text-color-secondary">
          <span className="flex align-items-center gap-2">
            <i className={icon} />
            {label}
          </span>
          <Link href={href} className="text-sm">
            View
          </Link>
        </div>
        <div className={`text-2xl font-semibold mt-2 ${tone === "danger" ? "text-red-500" : tone === "warning" ? "text-orange-500" : ""}`}>{value}</div>
        <small className="text-color-secondary line-height-3">{note}</small>
      </div>
    </div>
  );
}

type Part = { label: string; color: string; value: number; unit?: string };

/** A stacked bar of parts, each sized by its share of the total. */
function SplitBar({ parts }: { parts: Part[] }) {
  const total = parts.reduce((n, p) => n + p.value, 0);
  if (total <= 0) return <div className="split-bar" aria-hidden />;
  return (
    <div className="split-bar" role="img" aria-label={parts.map((p) => `${p.label} ${pct(p.value, total)}%`).join(", ")}>
      {parts
        .filter((p) => p.value > 0)
        .map((p) => (
          <span
            key={p.label}
            style={{ width: `${(p.value / total) * 100}%`, background: p.color }}
            title={`${p.label}: ${formatQty(p.value)}${p.unit ? ` ${p.unit}` : ""} (${pct(p.value, total)}%)`}
          />
        ))}
    </div>
  );
}

function Legend({ parts, format }: { parts: Part[]; format: (n: number) => string }) {
  const total = parts.reduce((n, p) => n + p.value, 0);
  return (
    <div className="flex flex-wrap gap-3 mt-2">
      {parts.map((p) => (
        <span key={p.label} className={`flex align-items-center gap-2 ${p.value ? "" : "text-color-secondary"}`}>
          <span className="split-swatch" style={{ background: p.color }} />
          <span>
            {p.label} · {format(p.value)}
            {total > 0 && p.value > 0 && <small className="text-color-secondary"> ({pct(p.value, total)}%)</small>}
          </span>
        </span>
      ))}
    </div>
  );
}
