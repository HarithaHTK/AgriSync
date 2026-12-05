"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Column } from "primereact/column";
import { DataTable, type DataTableExpandedRows } from "primereact/datatable";
import { Message } from "primereact/message";
import { SelectButton } from "primereact/selectbutton";
import { Tag } from "primereact/tag";
import { type ReactNode, useState } from "react";
import { formatLkr, type StockFinance, type StockFinanceIncoming, type StockFinanceLot, type StockFinanceProduct, type StockMoneySplit, type Viewer } from "@/lib/types";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { STATE_LABELS, STATE_SEVERITY } from "./stock-utils";

/** The ways money paid for a lot can end up, in the order of the money bar. */
const BUCKETS = [
  { key: "inStock", cost: "inStockValue", label: "In stock", color: "var(--green-500)", hint: "Still in stock, within best-before" },
  { key: "used", cost: "usedCost", label: "Used", color: "var(--blue-500)", hint: "Released for orders" },
  { key: "onMarket", cost: "onMarketCost", label: "On market", color: "var(--yellow-500)", hint: "Posted for sale, not sold yet" },
  { key: "sold", cost: "soldCost", label: "Sold", color: "var(--teal-500)", hint: "Sold on the market (at cost)" },
  { key: "wasted", cost: "wasteCost", label: "Wasted", color: "var(--red-500)", hint: "Discarded or past best-before" },
] as const satisfies readonly { key: keyof StockMoneySplit; cost: keyof StockMoneySplit; label: string; color: string; hint: string }[];

const LOT_VIEWS = [
  { value: "all", label: "All lots", match: () => true },
  { value: "in-stock", label: "In stock", match: (l: StockFinanceLot) => l.inStock > 0 },
  { value: "market", label: "Sold or on market", match: (l: StockFinanceLot) => l.sold > 0 || l.onMarket > 0 },
  { value: "wasted", label: "With waste", match: (l: StockFinanceLot) => l.wasted > 0 },
] as const;
type LotView = (typeof LOT_VIEWS)[number]["value"];

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

/**
 * The buyer's Insights page: how money moves through the stock. Totals up top (paid, to pay, wasted, earned), a bar of
 * where the money paid went, then the breakdown by product, by lot (filter kept in `?view=`) and for incoming supplies.
 */
export function InsightsPanel({ finance, viewer = "BUYER" }: { finance: StockFinance | null; viewer?: Viewer }) {
  if (!finance) return <Message severity="error" text="Could not load your insights." className="w-full justify-content-start" />;
  if (finance.lots.length === 0 && finance.incoming.length === 0) {
    return (
      <Message
        severity="info"
        text={
          viewer !== "BUYER"
            ? "No stock yet. Once you buy stock (My requests) or add supplies to your stock demands (Supply & demand), what it costs, waste and market sales show up here."
            : "No stock yet. Once supplies are accepted under Supply & demand, what they cost, waste and market sales show up here."
        }
        className="w-full justify-content-start"
      />
    );
  }
  const { totals } = finance;
  const toPay = totals.toPayAgreed + totals.toPayPending;

  return (
    <div className="flex flex-column gap-3">
      <div className="grid">
        <Kpi
          icon="pi pi-wallet"
          label="Paid for stock received"
          value={formatLkr(totals.paid)}
          note={`${finance.lots.length} lot${finance.lots.length === 1 ? "" : "s"} · ${formatLkr(totals.inStockValue)} still in stock${
            totals.unpricedLots > 0 ? ` · ${totals.unpricedLots} with no known cost (counted as 0)` : ""
          }`}
        />
        <Kpi
          icon="pi pi-truck"
          label="To pay for incoming"
          value={formatLkr(toPay)}
          note={
            <>
              {formatLkr(totals.toPayAgreed)} agreed · {formatLkr(totals.toPayPending)} pending
              {totals.unpricedIncoming > 0 && <> · {totals.unpricedIncoming} without a price</>}
            </>
          }
        />
        <Kpi
          icon="pi pi-trash"
          label="Lost to waste"
          value={formatLkr(totals.wasteCost)}
          tone={totals.wasteCost > 0 ? "danger" : undefined}
          note={`${pct(totals.wasteCost, totals.paid)}% of what you paid`}
        />
        <Kpi
          icon="pi pi-tags"
          label="Earned on the market"
          value={formatLkr(totals.revenue)}
          tone={totals.marketProfit > 0 ? "success" : totals.marketProfit < 0 ? "danger" : undefined}
          note={
            totals.soldCost > 0 ? (
              <>
                {totals.marketProfit >= 0 ? "Profit" : "Loss"} {formatLkr(Math.abs(totals.marketProfit))} on stock that cost {formatLkr(totals.soldCost)}
              </>
            ) : (
              "Nothing sold from stock yet"
            )
          }
        />
      </div>

      <SectionCard title="Where the money went">
        <p className="mt-0 mb-3 text-color-secondary">What you paid for received stock ({formatLkr(totals.paid)}), split by where that stock is now.</p>
        <MoneyBar split={totals} />
        <div className="grid mt-3">
          {BUCKETS.map((b) => (
            <div key={b.key} className="col-12 sm:col-6 lg:col">
              <div className="flex align-items-center gap-2">
                <span className="split-swatch" style={{ background: b.color }} />
                <span className="font-medium">{b.label}</span>
              </div>
              <div className="text-xl font-semibold mt-1">{formatLkr(totals[b.cost])}</div>
              <small className="text-color-secondary">
                {pct(totals[b.cost], totals.paid)}% · {b.hint}
              </small>
            </div>
          ))}
        </div>
        {(totals.soldCost > 0 || totals.revenue > 0) && (
          <div className="money-compare mt-3">
            <span className="text-color-secondary">Market sales:</span>
            <span>
              cost <strong>{formatLkr(totals.soldCost)}</strong>
            </span>
            <i className="pi pi-arrow-right text-color-secondary" />
            <span>
              earned <strong>{formatLkr(totals.revenue)}</strong>
            </span>
            <ProfitTag value={totals.marketProfit} />
          </div>
        )}
      </SectionCard>

      <ByProduct rows={finance.byProduct} />
      <ByLot lots={finance.lots} />
      <ToPay rows={finance.incoming} agreed={totals.toPayAgreed} pending={totals.toPayPending} />
    </div>
  );
}

function Kpi({ icon, label, value, note, tone }: { icon: string; label: string; value: string; note: ReactNode; tone?: "success" | "danger" }) {
  return (
    <div className="col-12 sm:col-6 xl:col-3">
      <div className="section-card h-full p-3">
        <div className="flex align-items-center gap-2 text-color-secondary">
          <i className={icon} />
          <span>{label}</span>
        </div>
        <div className={`text-2xl font-semibold mt-2 ${tone === "success" ? "text-green-500" : tone === "danger" ? "text-red-500" : ""}`}>{value}</div>
        <small className="text-color-secondary line-height-3">{note}</small>
      </div>
    </div>
  );
}

/** A stacked bar of where the money paid went. */
function MoneyBar({ split }: { split: Pick<StockMoneySplit, (typeof BUCKETS)[number]["cost"]> }) {
  const total = BUCKETS.reduce((n, b) => n + split[b.cost], 0);
  if (total <= 0) return <div className="split-bar" aria-hidden />;
  return (
    <div className="split-bar" role="img" aria-label={BUCKETS.map((b) => `${b.label} ${pct(split[b.cost], total)}%`).join(", ")}>
      {BUCKETS.filter((b) => split[b.cost] > 0).map((b) => (
        <span
          key={b.key}
          style={{ width: `${(split[b.cost] / total) * 100}%`, background: b.color }}
          title={`${b.label}: ${formatLkr(split[b.cost])} (${pct(split[b.cost], total)}%)`}
        />
      ))}
    </div>
  );
}

function ProfitTag({ value }: { value: number }) {
  if (value === 0) return <Tag value={formatLkr(0)} severity="secondary" />;
  return <Tag value={`${value > 0 ? "+" : "−"}${formatLkr(Math.abs(value))}`} severity={value > 0 ? "success" : "danger"} />;
}

const money = (n: number) => (n ? formatLkr(n) : "—");
/** "Rs. 1,200.00" with "12 kg" under it, or a dash when nothing went this way. */
const qtyMoney = (qty: number, amount: number, unit: string) =>
  qty ? (
    <div className="flex flex-column white-space-nowrap">
      <span>{formatLkr(amount)}</span>
      <small className="text-color-secondary">
        {formatQty(qty)} {unit}
      </small>
    </div>
  ) : (
    <span className="text-color-secondary">—</span>
  );

const productCell = (r: { product: string; category: string | null }) => (
  <div className="flex flex-column">
    <span className="font-medium">{r.product}</span>
    <small className="text-color-secondary">{r.category ?? "Uncategorized"}</small>
  </div>
);

function ByProduct({ rows }: { rows: StockFinanceProduct[] }) {
  return (
    <SectionCard title="By product" flush>
      <DataTable value={rows} dataKey={(r: StockFinanceProduct) => `${r.productId ?? r.product}|${r.unit}`} className="app-table" scrollable emptyMessage="No products yet.">
        <Column header="Product" body={productCell} />
        <Column header="Paid" body={(r: StockFinanceProduct) => qtyMoney(r.received, r.paid, r.unit)} />
        <Column header="In stock" body={(r: StockFinanceProduct) => qtyMoney(r.inStock, r.inStockValue, r.unit)} />
        <Column header="Used" body={(r: StockFinanceProduct) => qtyMoney(r.used, r.usedCost, r.unit)} />
        <Column header="Sold (cost)" body={(r: StockFinanceProduct) => qtyMoney(r.sold, r.soldCost, r.unit)} />
        <Column header="Earned" body={(r: StockFinanceProduct) => money(r.revenue)} />
        <Column header="Market profit" body={(r: StockFinanceProduct) => (r.sold || r.revenue ? <ProfitTag value={r.marketProfit} /> : "—")} />
        <Column
          header="Wasted"
          body={(r: StockFinanceProduct) => (
            <div className={r.wasted ? "text-red-500" : undefined}>{qtyMoney(r.wasted, r.wasteCost, r.unit)}</div>
          )}
        />
        <Column header="To pay" body={(r: StockFinanceProduct) => money(r.toPay)} />
      </DataTable>
    </SectionCard>
  );
}

function ByLot({ lots }: { lots: StockFinanceLot[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [view, setView] = useState<LotView>(() => LOT_VIEWS.find((v) => v.value === params.get("view"))?.value ?? "all");
  const [expanded, setExpanded] = useState<DataTableExpandedRows>({});
  const match = LOT_VIEWS.find((v) => v.value === view)!.match;
  const rows = lots.filter(match);

  function choose(next: LotView) {
    setView(next);
    const query = new URLSearchParams(params.toString());
    if (next === "all") query.delete("view");
    else query.set("view", next);
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  }

  return (
    <SectionCard
      title="By lot"
      flush
      actions={
        <SelectButton
          value={view}
          options={LOT_VIEWS.map((v) => ({ value: v.value, label: `${v.label} (${lots.filter(v.match).length})` }))}
          allowEmpty={false}
          onChange={(e) => choose(e.value as LotView)}
          aria-label="Filter lots"
        />
      }
    >
      <DataTable
        value={rows}
        dataKey="lotId"
        className="app-table"
        scrollable
        paginator={rows.length > 10}
        rows={10}
        expandedRows={expanded}
        onRowToggle={(e) => setExpanded(e.data as DataTableExpandedRows)}
        rowExpansionTemplate={(l: StockFinanceLot) => <LotSplit lot={l} />}
        emptyMessage="No lots match."
      >
        <Column expander style={{ width: "3rem" }} />
        <Column
          header="Lot"
          body={(l: StockFinanceLot) => (
            <div className="flex flex-column">
              <span className="font-medium white-space-nowrap">{l.code}</span>
              <small className="text-color-secondary">
                {l.product} · {l.supplierName}
              </small>
            </div>
          )}
        />
        <Column header="Stocked" body={(l: StockFinanceLot) => <span className="white-space-nowrap">{formatDue(l.stockedAt, true)}</span>} />
        <Column header="State" body={(l: StockFinanceLot) => <Tag value={STATE_LABELS[l.state]} severity={STATE_SEVERITY[l.state]} />} />
        <Column header="Unit price" body={(l: StockFinanceLot) => <span className="white-space-nowrap">{formatLkr(l.unitPrice)}</span>} />
        <Column header="Paid" body={(l: StockFinanceLot) => qtyMoney(l.received, l.paid, l.unit)} />
        <Column header="Where it went" style={{ minWidth: "10rem" }} body={(l: StockFinanceLot) => <MoneyBar split={l} />} />
        <Column header="Earned" body={(l: StockFinanceLot) => money(l.revenue)} />
        <Column header="Wasted" body={(l: StockFinanceLot) => <div className={l.wasted ? "text-red-500" : undefined}>{qtyMoney(l.wasted, l.wasteCost, l.unit)}</div>} />
      </DataTable>
    </SectionCard>
  );
}

/** One lot's money, bucket by bucket, shown when its row is expanded. */
function LotSplit({ lot }: { lot: StockFinanceLot }) {
  return (
    <div className="px-3 py-2">
      <div className="grid">
        {BUCKETS.map((b) => (
          <div key={b.key} className="col-6 md:col">
            <div className="flex align-items-center gap-2">
              <span className="split-swatch" style={{ background: b.color }} />
              <small className="text-color-secondary">{b.label}</small>
            </div>
            <div className="font-medium">{formatLkr(lot[b.cost])}</div>
            <small className="text-color-secondary">
              {formatQty(lot[b.key])} {lot.unit}
            </small>
          </div>
        ))}
      </div>
      {(lot.sold > 0 || lot.revenue > 0) && (
        <div className="money-compare mt-2">
          <span className="text-color-secondary">Sold {formatQty(lot.sold)} {lot.unit}:</span>
          <span>
            cost <strong>{formatLkr(lot.soldCost)}</strong>
          </span>
          <i className="pi pi-arrow-right text-color-secondary" />
          <span>
            earned <strong>{formatLkr(lot.revenue)}</strong>
          </span>
          <ProfitTag value={lot.marketProfit} />
        </div>
      )}
    </div>
  );
}

function ToPay({ rows, agreed, pending }: { rows: StockFinanceIncoming[]; agreed: number; pending: number }) {
  return (
    <SectionCard
      title="To pay · incoming supplies"
      flush
      actions={
        <span className="flex gap-2 flex-wrap">
          <Tag severity="info" value={`Agreed ${formatLkr(agreed)}`} />
          <Tag severity="warning" value={`Pending ${formatLkr(pending)}`} />
        </span>
      }
    >
      <DataTable value={rows} dataKey="id" className="app-table" scrollable emptyMessage="Nothing on its way.">
        <Column header="Product" body={productCell} />
        <Column header="Supplier" field="supplierName" />
        <Column header="Expected" body={(r: StockFinanceIncoming) => <span className="white-space-nowrap">{formatDue(r.date, true)}</span>} />
        <Column
          header="Status"
          body={(r: StockFinanceIncoming) => <Tag value={r.status === "AGREED" ? "Agreed" : "Pending"} severity={r.status === "AGREED" ? "info" : "warning"} />}
        />
        <Column header="Quantity" body={(r: StockFinanceIncoming) => `${formatQty(r.quantity)} ${r.unit}`} />
        <Column header="Unit price" body={(r: StockFinanceIncoming) => (r.unitPrice !== null ? formatLkr(r.unitPrice) : "—")} />
        <Column
          header="Amount"
          body={(r: StockFinanceIncoming) =>
            r.amount !== null ? <span className="font-medium">{formatLkr(r.amount)}</span> : <span className="text-color-secondary">Price not set</span>
          }
        />
      </DataTable>
    </SectionCard>
  );
}
