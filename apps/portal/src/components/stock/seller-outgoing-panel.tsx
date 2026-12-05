"use client";

import Link from "next/link";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable, type DataTableExpandedRows } from "primereact/datatable";
import { Tag } from "primereact/tag";
import { useState } from "react";
import { apiRequest } from "@/lib/api";
import { usePagination } from "@/lib/pagination";
import type { OrderStock, OrderStockLine, SellerOrder, TraderPortalPath } from "@/lib/types";
import { AssignProgress } from "../orders/assign-progress";
import { AssignStockDialog } from "../orders/assign-stock-dialog";
import { isOrderEditable, PIECE_STATUS_LABELS, PIECE_STATUS_SEVERITY } from "../orders/order-utils";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { QUALITY_LABELS, QUALITY_SEVERITY } from "./stock-utils";

const MONO = { fontFamily: "ui-monospace, Menlo, monospace" };
const pad = (n: number) => String(n).padStart(2, "0");
const localDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export type OutgoingState = "OUTGOING" | "RELEASED";
export const isOutgoing = (o: SellerOrder) => o.status === "IN_PROGRESS" || o.status === "READY";
export const isReleased = (o: SellerOrder) => o.status === "DELIVERED";

/**
 * Everything the seller has agreed to send out, order by order (market and off-market). OUTGOING: orders not delivered
 * yet, with what covers them (stock from lots, suppliers' pieces) and what isn't covered yet; assign stock or take it
 * back here. RELEASED: delivered orders and the batches they went out with.
 */
export function SellerOutgoingPanel({
  orders,
  state,
  onChanged,
  onError,
  basePath = "/seller",
}: {
  orders: SellerOrder[];
  state: OutgoingState;
  /** The portal the links point into. */
  basePath?: TraderPortalPath;
  onChanged: (detail: string) => void;
  onError: (detail: string) => void;
}) {
  const outgoing = state === "OUTGOING";
  const rows = orders
    .filter(outgoing ? isOutgoing : isReleased)
    .sort((a, b) => (outgoing ? a.date.localeCompare(b.date) : (b.deliveredAt ?? "").localeCompare(a.deliveredAt ?? "")));
  const [expanded, setExpanded] = useState<DataTableExpandedRows>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [assigning, setAssigning] = useState<SellerOrder | null>(null);
  const paging = usePagination(rows.length, state);
  const totals = new Map<string, { total: number; open: number }>();
  for (const o of rows) {
    const t = totals.get(o.unit) ?? { total: 0, open: 0 };
    totals.set(o.unit, { total: t.total + o.quantity, open: t.open + o.unassigned });
  }

  async function takeBack(o: SellerOrder, a: OrderStock) {
    setBusy(a.id);
    const result = await apiRequest("POST", `/api/orders/${o.id}/stock/${a.id}/cancel`, {});
    setBusy(null);
    if (!result.ok) return onError(result.errors.join(" "));
    onChanged(`${formatQty(a.quantity)} ${o.unit} of ${o.product} went back into ${a.lines.map((l) => l.lotCode).join(", ")}.`);
  }

  const lotCodes = (o: SellerOrder) => [...new Set(o.stock.flatMap((a) => a.lines.map((l) => l.lotCode)))];

  return (
    <SectionCard
      flush
      title={outgoing ? "To deliver" : "Delivered"}
      actions={
        totals.size > 0 && (
          <span className="font-medium">
            {[...totals].map(([unit, t]) => `${formatQty(t.total)} ${unit}`).join(" + ")}
            {outgoing && [...totals.values()].some((t) => t.open > 0) && (
              <span className="text-orange-500">
                {" · "}
                {[...totals].filter(([, t]) => t.open > 0).map(([unit, t]) => `${formatQty(t.open)} ${unit}`).join(" + ")} not covered
              </span>
            )}
          </span>
        )
      }
    >
      <p className="px-4 pt-3 m-0 text-color-secondary line-height-3">
        {outgoing
          ? "Every order you've agreed to deliver and haven't delivered yet, from the market and off it, even with no stock set aside. Assign stock from your lots here, or open the order to add suppliers. It moves to Released when you mark the order delivered."
          : "Orders you delivered, with the batches from your stock and the suppliers that filled them."}
      </p>
      <DataTable
        value={rows}
        dataKey="id"
        className="app-table mt-2"
        expandedRows={expanded}
        onRowToggle={(e) => setExpanded(e.data as DataTableExpandedRows)}
        rowExpansionTemplate={(o: SellerOrder) => <Details order={o} outgoing={outgoing} busy={busy} onTakeBack={(a) => takeBack(o, a)} />}
        emptyMessage={outgoing ? "No open orders. Orders you accept on the market or add off-market show here." : "No delivered orders yet."}
        {...paging}
      >
        <Column expander style={{ width: "3rem" }} />
        <Column
          header="Order"
          body={(o: SellerOrder) => (
            <div className="flex flex-column gap-1 align-items-start">
              <Link href={`${basePath}/orders/${o.id}`} className="font-medium no-underline">
                {o.product} for {o.buyerName}
              </Link>
              {o.source === "MANUAL" && <Tag value="Off-market" icon="pi pi-user" severity="secondary" rounded className="text-xs" />}
            </div>
          )}
        />
        <Column header="Quantity" body={(o: SellerOrder) => <strong className="white-space-nowrap">{`${formatQty(o.quantity)} ${o.unit}`}</strong>} />
        <Column
          header="Covered"
          body={(o: SellerOrder) => (
            <span className="flex flex-column gap-1">
              <AssignProgress o={o} />
              {outgoing && o.unassigned > 0 && (
                <small className="text-orange-500 font-medium">
                  {formatQty(o.unassigned)} {o.unit} not covered
                </small>
              )}
            </span>
          )}
        />
        <Column
          header="Batches"
          body={(o: SellerOrder) => {
            const codes = lotCodes(o);
            return codes.length ? (
              <span className="flex flex-wrap gap-1">
                {codes.map((c) => (
                  <Tag key={c} value={c} severity="secondary" style={MONO} />
                ))}
              </span>
            ) : (
              <span className="text-color-secondary text-sm">No stock assigned</span>
            );
          }}
        />
        <Column
          header={outgoing ? "Deliver by" : "Delivered"}
          body={(o: SellerOrder) => (
            <span className="white-space-nowrap">{formatDue(outgoing || !o.deliveredAt ? o.date : localDay(o.deliveredAt), true)}</span>
          )}
        />
        {outgoing && (
          <Column
            header={<span className="p-hidden-accessible">Actions</span>}
            align="right"
            body={(o: SellerOrder) =>
              o.unassigned > 0 && isOrderEditable(o) ? (
                <Button type="button" label="Assign from stock" icon="pi pi-box" size="small" outlined onClick={() => setAssigning(o)} disabled={busy !== null} />
              ) : null
            }
          />
        )}
      </DataTable>
      {assigning && (
        <AssignStockDialog
          order={assigning}
          onClose={() => setAssigning(null)}
          onAssigned={(detail) => {
            setAssigning(null);
            onChanged(detail);
          }}
        />
      )}
    </SectionCard>
  );
}

/** What fills one order: stock assigned from lots (with take back while it's outgoing) and suppliers' pieces. */
function Details({
  order: o,
  outgoing,
  busy,
  onTakeBack,
}: {
  order: SellerOrder;
  outgoing: boolean;
  busy: string | null;
  onTakeBack: (a: OrderStock) => void;
}) {
  const pieces = o.pieces.filter((p) => p.status !== "CANCELLED");
  return (
    <div className="flex flex-column gap-3 py-2">
      <div>
        <div className="font-medium mb-2">From your stock</div>
        {o.stock.length === 0 ? (
          <span className="text-color-secondary text-sm">Nothing assigned from your lots.</span>
        ) : (
          o.stock.map((a) => (
            <div key={a.id} className="mb-2">
              <div className="flex align-items-center gap-2 mb-1">
                <strong>
                  {formatQty(a.quantity)} {o.unit}
                </strong>
                <small className="text-color-secondary" style={MONO}>
                  {a.code}
                </small>
                {outgoing && (
                  <Button
                    type="button"
                    label="Take back"
                    icon="pi pi-undo"
                    size="small"
                    text
                    severity="secondary"
                    onClick={() => onTakeBack(a)}
                    loading={busy === a.id}
                    disabled={busy !== null}
                    tooltip="Put this stock back into its lots"
                    tooltipOptions={{ position: "top" }}
                  />
                )}
              </div>
              <Lines lines={a.lines} unit={o.unit} />
            </div>
          ))
        )}
      </div>
      <div>
        <div className="font-medium mb-2">From suppliers</div>
        {pieces.length === 0 ? (
          <span className="text-color-secondary text-sm">No suppliers on this order.</span>
        ) : (
          <DataTable value={pieces} size="small" className="app-table">
            <Column header="Supplier" field="supplierName" />
            <Column header="Quantity" body={(p: SellerOrder["pieces"][number]) => `${formatQty(p.quantity)} ${o.unit}`} />
            <Column
              header="Status"
              body={(p: SellerOrder["pieces"][number]) => (
                <span className="flex align-items-center gap-2 flex-wrap">
                  <Tag value={PIECE_STATUS_LABELS[p.status]} severity={PIECE_STATUS_SEVERITY[p.status]} />
                  {p.lotCode && <small className="text-color-secondary">In stock as {p.lotCode}</small>}
                </span>
              )}
            />
          </DataTable>
        )}
      </div>
    </div>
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
