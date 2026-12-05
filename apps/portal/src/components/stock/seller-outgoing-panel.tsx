"use client";

import Link from "next/link";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable, type DataTableExpandedRows } from "primereact/datatable";
import { Tag } from "primereact/tag";
import { useState } from "react";
import { apiRequest } from "@/lib/api";
import type { OrderStockLine, SellerOutgoing } from "@/lib/types";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { QUALITY_LABELS, QUALITY_SEVERITY } from "./stock-utils";

const MONO = { fontFamily: "ui-monospace, Menlo, monospace" };
const pad = (n: number) => String(n).padStart(2, "0");
const localDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/**
 * Stock from the seller's lots assigned to their orders. OUTGOING: the order isn't delivered yet (stock can still be
 * taken back into its lots). RELEASED: the order was delivered with it. Expand a row for the batches it came from.
 */
export function SellerOutgoingPanel({
  rows,
  state,
  onChanged,
  onError,
}: {
  rows: SellerOutgoing[];
  state: SellerOutgoing["state"];
  onChanged: (detail: string) => void;
  onError: (detail: string) => void;
}) {
  const [expanded, setExpanded] = useState<DataTableExpandedRows>({});
  const [busy, setBusy] = useState<string | null>(null);
  const shown = rows.filter((r) => r.state === state);
  const outgoing = state === "OUTGOING";
  const totals = new Map<string, number>();
  for (const r of shown) totals.set(r.unit, (totals.get(r.unit) ?? 0) + r.quantity);

  async function takeBack(r: SellerOutgoing) {
    setBusy(r.id);
    const result = await apiRequest("POST", `/api/orders/${r.orderId}/stock/${r.id}/cancel`, {});
    setBusy(null);
    if (!result.ok) return onError(result.errors.join(" "));
    onChanged(`${formatQty(r.quantity)} ${r.unit} of ${r.product} went back into ${r.lines.map((l) => l.lotCode).join(", ")}.`);
  }

  return (
    <SectionCard
      flush
      title={outgoing ? "Assigned to orders, not delivered yet" : "Delivered to buyers"}
      actions={
        totals.size > 0 && (
          <span className="font-medium">
            {[...totals].map(([unit, qty]) => `${formatQty(qty)} ${unit}`).join(" + ")} in total
          </span>
        )
      }
    >
      <p className="px-4 pt-3 m-0 text-color-secondary line-height-3">
        {outgoing
          ? "Stock from your lots set aside for orders. It moves to Released when you mark the order delivered. Take it back if plans change."
          : "Stock from your lots that went to buyers with delivered orders, and the batches it came from."}
      </p>
      <DataTable
        value={shown}
        dataKey="id"
        className="app-table mt-2"
        expandedRows={expanded}
        onRowToggle={(e) => setExpanded(e.data as DataTableExpandedRows)}
        rowExpansionTemplate={(r: SellerOutgoing) => <Lines lines={r.lines} unit={r.unit} />}
        emptyMessage={
          outgoing ? "No stock assigned to open orders. Open an order and use Assign from stock." : "Nothing released yet. Stock shows here once its order is delivered."
        }
      >
        <Column expander style={{ width: "3rem" }} />
        <Column
          header="Order"
          body={(r: SellerOutgoing) => (
            <div className="flex flex-column gap-1">
              <Link href={`/seller/orders/${r.orderId}`} className="font-medium no-underline">
                {r.product} for {r.buyer}
              </Link>
              <small className="text-color-secondary" style={MONO}>
                {r.code}
              </small>
            </div>
          )}
        />
        <Column header="Quantity" body={(r: SellerOutgoing) => <strong className="white-space-nowrap">{`${formatQty(r.quantity)} ${r.unit}`}</strong>} />
        <Column
          header="Batches"
          body={(r: SellerOutgoing) => (
            <span className="flex flex-wrap gap-1">
              {r.lines.map((l) => (
                <Tag key={`${l.lotCode}-${l.quantity}`} value={l.lotCode} severity="secondary" style={MONO} />
              ))}
            </span>
          )}
        />
        <Column
          header={outgoing ? "Deliver by" : "Delivered"}
          body={(r: SellerOutgoing) => (
            <span className="white-space-nowrap">{formatDue(outgoing || !r.deliveredAt ? r.orderDate : localDay(r.deliveredAt), true)}</span>
          )}
        />
        {outgoing && (
          <Column
            header={<span className="p-hidden-accessible">Actions</span>}
            align="right"
            body={(r: SellerOutgoing) => (
              <Button
                type="button"
                label="Take back"
                icon="pi pi-undo"
                size="small"
                text
                severity="secondary"
                onClick={() => takeBack(r)}
                loading={busy === r.id}
                disabled={busy !== null}
                tooltip="Put this stock back into its lots"
                tooltipOptions={{ position: "top" }}
              />
            )}
          />
        )}
      </DataTable>
    </SectionCard>
  );
}

/** The batches stock came from, in the order they were used. */
export function Lines({ lines, unit }: { lines: OrderStockLine[]; unit: string }) {
  return (
    <DataTable value={lines} size="small" className="app-table">
      <Column header="Lot" body={(l: OrderStockLine) => <span style={MONO}>{l.lotCode}</span>} />
      <Column header="Supplier" field="supplierName" />
      <Column
        header="Quality"
        body={(l: OrderStockLine) => (l.quality ? <Tag value={QUALITY_LABELS[l.quality]} severity={QUALITY_SEVERITY[l.quality]} /> : <span className="text-color-secondary">Not checked</span>)}
      />
      <Column header="Best before" body={(l: OrderStockLine) => (l.bestBefore ? formatDue(l.bestBefore, true) : "—")} />
      <Column header="Quantity" body={(l: OrderStockLine) => `${formatQty(l.quantity)} ${unit}`} />
    </DataTable>
  );
}
