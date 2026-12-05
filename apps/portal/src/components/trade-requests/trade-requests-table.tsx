"use client";

import Link from "next/link";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dialog } from "primereact/dialog";
import { InputText } from "primereact/inputtext";
import { Tag } from "primereact/tag";
import { useState } from "react";
import { apiRequest } from "@/lib/api";
import { usePagination } from "@/lib/pagination";
import { type Demand, formatLkr, type Product, type SellerOrder, type Trader, type TradeDirection, type TradeRequest, type TradeRequestStatus, type PortalPath } from "@/lib/types";
import { LinkDemandDialog } from "./link-demand-dialog";
import { FormErrors } from "../form-errors";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { TradeRequestDialog } from "./trade-request-dialog";

const STATUS_LABELS: Record<TradeRequestStatus, string> = { PENDING: "Pending", ACCEPTED: "Accepted", REJECTED: "Declined", WITHDRAWN: "Withdrawn" };
const STATUS_SEVERITY: Record<TradeRequestStatus, "warning" | "success" | "danger" | "secondary"> = {
  PENDING: "warning",
  ACCEPTED: "success",
  REJECTED: "danger",
  WITHDRAWN: "secondary",
};

/**
 * Off-market requests in one direction, with the actions to record the trader's answer. SELL: accepted becomes an order.
 * BUY: accepted becomes a piece of the order it's for, or waits under My stocks → Incoming.
 */
export function TradeRequestsTable({
  direction,
  requests,
  traders,
  products,
  orders,
  demands = [],
  onChanged,
  onError,
  basePath = "/seller",
}: {
  direction: TradeDirection;
  requests: TradeRequest[];
  traders: Trader[];
  products: Product[];
  orders: SellerOrder[];
  /** Your stock demands, which buying requests can be for. */
  demands?: Demand[];
  onChanged: (detail: string) => void;
  onError: (detail: string) => void;
  /** The portal the links point into; "/dashboard" for buyers (who buy only for their demands). */
  basePath?: PortalPath;
}) {
  const sell = direction === "SELL";
  const buyer = basePath === "/dashboard";
  const rows = requests.filter((r) => r.direction === direction);
  const pending = rows.filter((r) => r.status === "PENDING").length;
  const paging = usePagination(rows.length);
  const [editing, setEditing] = useState<TradeRequest | "new" | null>(null);
  const [declining, setDeclining] = useState<TradeRequest | null>(null);
  const [linking, setLinking] = useState<TradeRequest | null>(null);
  /** Buying requests whose demand can still change: pending, or accepted for stock and not received yet. */
  // Buyers pick their demand in the request itself; linking later is for sellers' and suppliers' purchases.
  const linkable = (r: TradeRequest) => !buyer && r.direction === "BUY" && (r.status === "PENDING" || (r.status === "ACCEPTED" && r.forStock && !r.receivedAt));
  const [busy, setBusy] = useState<string | null>(null);

  async function act(r: TradeRequest, action: "accept" | "withdraw") {
    setBusy(r.id);
    const result = await apiRequest<TradeRequest>("POST", `/api/trade-requests/${r.id}/${action}`, action === "accept" ? undefined : {});
    setBusy(null);
    if (!result.ok) return onError(result.errors.join(" "));
    if (action === "withdraw") return onChanged(`Withdrew your request to ${r.trader.name}.`);
    const d = result.data;
    onChanged(
      d.orderId
        ? `${r.trader.name} agreed. It's now an order to fill under Orders.`
        : d.pieceId
          ? `${r.trader.name} agreed. They're now a supplier on that order.`
          : `${r.trader.name} agreed. Receive it under My stocks → Incoming when it arrives.`,
    );
  }

  function outcome(r: TradeRequest) {
    if (r.orderId) return <Link href={`${basePath}/orders/${r.orderId}`} className="text-sm no-underline">View order</Link>;
    if (r.pieceId && r.targetOrderId) return <Link href={`${basePath}/orders/${r.targetOrderId}`} className="text-sm no-underline">View order</Link>;
    if (r.lotCode) return <small className="text-color-secondary">In stock as {r.lotCode}</small>;
    if (r.supplyId) return <Link href={buyer ? "/dashboard/supply-demand" : `${basePath}/supply-demand?tab=supply`} className="text-sm no-underline">View supply</Link>;
    if (r.status === "ACCEPTED" && r.forStock) return <Link href={`${basePath}/produce?tab=incoming`} className="text-sm no-underline">Receive under Incoming</Link>;
    if (r.status === "REJECTED" && r.rejectReason) return <small className="text-color-secondary">{r.rejectReason}</small>;
    return null;
  }

  return (
    <SectionCard
      title={
        <span>
          Off-market {sell ? "selling" : "buying"} requests {pending > 0 && <Tag value={`${pending} pending`} severity="warning" rounded className="ml-2" />}
        </span>
      }
      actions={<Button type="button" label="New request" icon="pi pi-plus" size="small" onClick={() => setEditing("new")} />}
      className="mb-3"
      flush
    >
      <p className="text-color-secondary m-0 px-4 pt-3 line-height-3">
        {sell
          ? "Offers to supply your traders outside the market. When one agrees, mark it accepted and it becomes an order."
          : "Stock you've asked your traders for outside the market, for an order or for your stock. When one agrees, mark it accepted."}
      </p>
      <DataTable
        value={rows}
        dataKey="id"
        size="small"
        className="app-table mt-2"
        emptyMessage={sell ? "No off-market selling requests. Add one for a buyer you deal with directly." : "No off-market buying requests. Add one for a supplier you deal with directly."}
        {...paging}
      >
        <Column
          header={sell ? "Buyer" : "Supplier"}
          body={(r: TradeRequest) => (
            <span className="flex flex-column gap-1">
              <span className="font-medium">{r.trader.name}</span>
              {r.trader.phone && <small className="text-color-secondary">{r.trader.phone}</small>}
            </span>
          )}
        />
        <Column
          header="Product"
          body={(r: TradeRequest) => (
            <span className="flex flex-column gap-1">
              <span>{r.product}</span>
              {!sell && (
                <small className="text-color-secondary">
                  {r.forStock ? "For my stock" : r.demandId ? `For ${buyer ? "demand" : "stock demand"} · ${r.demandLabel}` : `For ${r.targetOrderBuyer ?? "an order"}'s order`}
                </small>
              )}
            </span>
          )}
        />
        <Column
          header="Quantity"
          body={(r: TradeRequest) => (
            <span className="flex flex-column gap-1">
              <strong className="white-space-nowrap">
                {formatQty(r.quantity)} {r.unit}
              </strong>
              <small className="text-color-secondary white-space-nowrap">
                {r.unitPrice === null ? "No price yet" : `${formatLkr(r.unitPrice)} / ${r.unit}`}
              </small>
            </span>
          )}
        />
        <Column header={sell ? "Deliver" : "Receive"} body={(r: TradeRequest) => <span className="white-space-nowrap">{formatDue(r.date, true)}</span>} />
        <Column
          header="Status"
          body={(r: TradeRequest) => (
            <span className="flex flex-column gap-1 align-items-start">
              <Tag value={STATUS_LABELS[r.status]} severity={STATUS_SEVERITY[r.status]} />
              {outcome(r)}
            </span>
          )}
        />
        <Column
          header={<span className="p-hidden-accessible">Actions</span>}
          align="right"
          body={(r: TradeRequest) =>
            r.status !== "PENDING" ? (
              linkable(r) ? (
                <Button type="button" label="Link to demand" icon="pi pi-link" size="small" text onClick={() => setLinking(r)} disabled={busy !== null} />
              ) : null
            ) : (
              <span className="flex flex-wrap justify-content-end gap-1">
                {linkable(r) && (
                  <Button type="button" icon="pi pi-link" size="small" text aria-label="Change what it's for" tooltip="Change what it's for" tooltipOptions={{ position: "top" }} onClick={() => setLinking(r)} disabled={busy !== null} />
                )}
                <Button type="button" label="Accepted" icon="pi pi-check" size="small" text onClick={() => act(r, "accept")} loading={busy === r.id} disabled={busy !== null} tooltip="They agreed" tooltipOptions={{ position: "top" }} />
                <Button type="button" label="Declined" icon="pi pi-times" size="small" text severity="danger" onClick={() => setDeclining(r)} disabled={busy !== null} />
                <Button type="button" icon="pi pi-pencil" size="small" text aria-label="Edit" onClick={() => setEditing(r)} disabled={busy !== null} />
                <Button type="button" icon="pi pi-undo" size="small" text severity="secondary" aria-label="Withdraw" tooltip="Withdraw" tooltipOptions={{ position: "top" }} onClick={() => act(r, "withdraw")} disabled={busy !== null} />
              </span>
            )
          }
        />
      </DataTable>

      {editing && (
        <TradeRequestDialog
          direction={direction}
          request={editing === "new" ? undefined : editing}
          traders={traders}
          products={products}
          orders={orders}
          demands={demands}
          buyer={buyer}
          onClose={() => setEditing(null)}
          onSaved={(r) => {
            const added = editing === "new";
            setEditing(null);
            onChanged(added ? `Added a request to ${r.trader.name}. Mark it accepted when they agree.` : "Request updated.");
          }}
        />
      )}
      {linking && (
        <LinkDemandDialog
          kind="TRADE"
          request={linking}
          orders={orders}
          demands={demands}
          onClose={() => setLinking(null)}
          onDone={(d) => (setLinking(null), onChanged(d))}
        />
      )}
      {declining && <DeclineDialog request={declining} onClose={() => setDeclining(null)} onDone={(d) => (setDeclining(null), onChanged(d))} />}
    </SectionCard>
  );
}

function DeclineDialog({ request, onClose, onDone }: { request: TradeRequest; onClose: () => void; onDone: (detail: string) => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  async function save() {
    setBusy(true);
    const result = await apiRequest("POST", `/api/trade-requests/${request.id}/reject`, { reason: reason.trim() || null });
    setBusy(false);
    if (!result.ok) return setErrors(result.errors);
    onDone(`Recorded that ${request.trader.name} declined.`);
  }
  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "28rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={`${request.trader.name} declined?`}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="button" label="Yes, declined" severity="danger" onClick={save} loading={busy} />
        </div>
      }
    >
      <FormErrors errors={errors} />
      <label htmlFor="decline-reason" className="block mb-2">
        Reason (optional)
      </label>
      <InputText id="decline-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} className="w-full" placeholder="e.g. Found another supplier" />
    </Dialog>
  );
}
