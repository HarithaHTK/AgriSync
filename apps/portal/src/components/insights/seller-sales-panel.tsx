"use client";

import Link from "next/link";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Message } from "primereact/message";
import { Tag } from "primereact/tag";
import type { ReactNode } from "react";
import { formatLkr, type SellerOrder } from "@/lib/types";
import { SectionCard } from "../section-card";
import { formatQty } from "../supply-demand/demand-utils";

const money = (n: number) => Math.round(n * 100) / 100;
const isOpen = (o: SellerOrder) => o.status === "IN_PROGRESS" || o.status === "READY";

type Sum = { orders: number; quantity: number; revenue: number; cost: number; margin: number; costIncomplete: boolean };
const empty = (): Sum => ({ orders: 0, quantity: 0, revenue: 0, cost: 0, margin: 0, costIncomplete: false });
const add = (s: Sum, o: SellerOrder) => {
  s.orders++;
  s.quantity += o.quantity;
  s.revenue += o.revenue;
  s.cost += o.cost;
  s.margin += o.margin;
  s.costIncomplete ||= o.costIncomplete;
};

type ProductRow = { key: string; product: string; unit: string; delivered: Sum; open: Sum };

/**
 * A seller's sales: what delivered orders earned and cost (supplier pieces and stock from lots), the margin, what open
 * orders are worth and how much of them isn't covered yet, by product and by market vs off-market. From their orders.
 */
export function SellerSalesPanel({ orders }: { orders: SellerOrder[] }) {
  const live = orders.filter((o) => o.status !== "CANCELLED");
  if (live.length === 0) {
    return (
      <Message
        severity="info"
        text="No sales yet. Orders appear once a buyer accepts your request on the market, or you add or accept one off the market."
        className="w-full justify-content-start"
      />
    );
  }
  const delivered = empty();
  const open = empty();
  const bySource = { MARKET: empty(), MANUAL: empty() };
  const products = new Map<string, ProductRow>();
  let uncovered = 0;
  for (const o of live) {
    const key = `${o.product.toLowerCase()}|${o.unit}`;
    const p = products.get(key) ?? { key, product: o.product, unit: o.unit, delivered: empty(), open: empty() };
    if (o.status === "DELIVERED") {
      add(delivered, o);
      add(p.delivered, o);
      add(bySource[o.source], o);
    } else if (isOpen(o)) {
      add(open, o);
      add(p.open, o);
      if (o.unassigned > 0) uncovered++;
    }
    products.set(key, p);
  }
  const rows = [...products.values()].sort((a, b) => b.delivered.revenue + b.open.revenue - (a.delivered.revenue + a.open.revenue));
  const marginPct = delivered.revenue ? Math.round((delivered.margin / delivered.revenue) * 1000) / 10 : 0;

  return (
    <div className="flex flex-column gap-3">
      <div className="grid">
        <Kpi icon="pi pi-check-circle" label="Delivered sales" value={formatLkr(money(delivered.revenue))} note={`${delivered.orders} order${delivered.orders === 1 ? "" : "s"} delivered`} />
        <Kpi
          icon="pi pi-wallet"
          label="Cost of those sales"
          value={formatLkr(money(delivered.cost))}
          note={delivered.costIncomplete ? "Some suppliers have no price yet, so it's incomplete" : "Supplier pieces and stock from your lots"}
        />
        <Kpi
          icon="pi pi-chart-line"
          label="Margin"
          value={formatLkr(money(delivered.margin))}
          tone={delivered.margin > 0 ? "success" : delivered.margin < 0 ? "danger" : undefined}
          note={delivered.revenue ? `${marginPct}% of sales` : "Nothing delivered yet"}
        />
        <Kpi
          icon="pi pi-send"
          label="Open orders"
          value={formatLkr(money(open.revenue))}
          tone={uncovered ? "danger" : undefined}
          note={
            <>
              {open.orders} to deliver{uncovered ? ` · ${uncovered} not fully covered` : ""} ·{" "}
              <Link href="/seller/produce?tab=outgoing" className="no-underline">
                Outgoing
              </Link>
            </>
          }
        />
      </div>

      <SectionCard title="Sales by product" flush>
        <DataTable value={rows} dataKey="key" className="app-table" paginator={rows.length > 10} rows={10}>
          <Column header="Product" body={(r: ProductRow) => <span className="font-medium">{r.product}</span>} />
          <Column header="Delivered" body={(r: ProductRow) => qtyMoney(r.delivered, r.unit)} />
          <Column header="Cost" body={(r: ProductRow) => (r.delivered.orders ? formatLkr(money(r.delivered.cost)) + (r.delivered.costIncomplete ? "*" : "") : "—")} />
          <Column header="Margin" body={(r: ProductRow) => (r.delivered.orders ? <MarginTag value={money(r.delivered.margin)} /> : "—")} />
          <Column header="Open orders" body={(r: ProductRow) => qtyMoney(r.open, r.unit)} />
        </DataTable>
      </SectionCard>

      <SectionCard title="Market and off-market (delivered)" flush>
        <DataTable
          value={[
            { key: "MARKET", label: "On the market", s: bySource.MARKET },
            { key: "MANUAL", label: "Off the market", s: bySource.MANUAL },
          ]}
          dataKey="key"
          className="app-table"
        >
          <Column header="Where" field="label" />
          <Column header="Orders" body={(r: { s: Sum }) => r.s.orders} />
          <Column header="Sales" body={(r: { s: Sum }) => formatLkr(money(r.s.revenue))} />
          <Column header="Cost" body={(r: { s: Sum }) => formatLkr(money(r.s.cost))} />
          <Column header="Margin" body={(r: { s: Sum }) => (r.s.orders ? <MarginTag value={money(r.s.margin)} /> : "—")} />
        </DataTable>
      </SectionCard>
    </div>
  );
}

function qtyMoney(s: Sum, unit: string) {
  if (!s.orders) return <span className="text-color-secondary">—</span>;
  return (
    <span className="flex flex-column">
      <span className="white-space-nowrap">{formatLkr(money(s.revenue))}</span>
      <small className="text-color-secondary white-space-nowrap">
        {formatQty(Math.round(s.quantity * 1000) / 1000)} {unit} · {s.orders} order{s.orders === 1 ? "" : "s"}
      </small>
    </span>
  );
}

function MarginTag({ value }: { value: number }) {
  if (value === 0) return <Tag value={formatLkr(0)} severity="secondary" />;
  return <Tag value={`${value > 0 ? "+" : "−"}${formatLkr(Math.abs(value))}`} severity={value > 0 ? "success" : "danger"} />;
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
