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

const STATUS_LABELS: Record<TradeRequestStatus, string> = {
  PENDING: "Pending",
  ACCEPTED: "Accepted",
  REJECTED: "Declined",
  WITHDRAWN: "Withdrawn",
  CANCELLED: "Cancelled",
};
const STATUS_SEVERITY: Record<TradeRequestStatus, "warning" | "success" | "danger" | "secondary"> = {
  PENDING: "warning",
  ACCEPTED: "success",
  REJECTED: "danger",
  WITHDRAWN: "secondary",
  CANCELLED: "danger",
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
  const [adding, setAdding] = useState(false);

  return (
    <SectionCard
      title={
        <span>
          Off-market {sell ? "selling" : "buying"} requests {pending > 0 && <Tag value={`${pending} pending`} severity="warning" rounded className="ml-2" />}
        </span>
      }
      actions={<Button type="button" label="New request" icon="pi pi-plus" size="small" onClick={() => setAdding(true)} />}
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
        <Column header="Status" body={(r: TradeRequest) => <TradeRequestStatusCell request={r} basePath={basePath} />} />
        <Column
          header={<span className="p-hidden-accessible">Actions</span>}
          align="right"
          body={(r: TradeRequest) => (
            <TradeRequestActions
              request={r}
              traders={traders}
              products={products}
              orders={orders}
              demands={demands}
              basePath={basePath}
              onChanged={onChanged}
              onError={onError}
            />
          )}
        />
      </DataTable>

      {adding && (
        <TradeRequestDialog
          direction={direction}
          traders={traders}
          products={products}
          orders={orders}
          demands={demands}
          buyer={buyer}
          onClose={() => setAdding(false)}
          onSaved={(r) => {
            setAdding(false);
            onChanged(`Added a request to ${r.trader.name}. Mark it accepted when they agree.`);
          }}
        />
      )}
    </SectionCard>
  );
}

/** Where a supply added by hand has got to, as the request's status. */
const supplyLabel = (r: TradeRequest) =>
  r.status === "ACCEPTED" && r.receivedAt ? "Received" : r.fromSupply && r.status === "ACCEPTED" ? "Accepted · agreed" : STATUS_LABELS[r.status];

/** An off-market request's status, with a link to what it became (order, supply, lot) or the decline reason. */
export function TradeRequestStatusCell({ request: r, basePath = "/seller" }: { request: TradeRequest; basePath?: PortalPath }) {
  const buyer = basePath === "/dashboard";
  const outcome = r.orderId ? (
    <Link href={`${basePath}/orders/${r.orderId}`} className="text-sm no-underline">View order</Link>
  ) : r.pieceId && r.targetOrderId ? (
    <Link href={`${basePath}/orders/${r.targetOrderId}`} className="text-sm no-underline">View order</Link>
  ) : r.lotCode ? (
    <small className="text-color-secondary">In stock as {r.lotCode}</small>
  ) : r.supplyId ? (
    <Link href={buyer ? "/dashboard/supply-demand" : `${basePath}/supply-demand?tab=supply`} className="text-sm no-underline">View supply</Link>
  ) : r.status === "ACCEPTED" && r.forStock ? (
    <Link href={`${basePath}/produce?tab=incoming`} className="text-sm no-underline">Receive under Incoming</Link>
  ) : r.status === "REJECTED" && r.rejectReason ? (
    <small className="text-color-secondary">{r.rejectReason}</small>
  ) : null;
  return (
    <span className="flex flex-column gap-1 align-items-start">
      <Tag value={supplyLabel(r)} severity={r.receivedAt && r.status === "ACCEPTED" ? "info" : STATUS_SEVERITY[r.status]} className="white-space-nowrap" />
      {outcome}
    </span>
  );
}

/** What you can do with one off-market request: record the trader's answer, edit, withdraw, or change what it's for. */
export function TradeRequestActions({
  request: r,
  traders,
  products,
  orders,
  demands = [],
  basePath = "/seller",
  onChanged,
  onError,
}: {
  request: TradeRequest;
  traders: Trader[];
  products: Product[];
  orders: SellerOrder[];
  demands?: Demand[];
  basePath?: PortalPath;
  onChanged: (detail: string) => void;
  onError: (detail: string) => void;
}) {
  const buyer = basePath === "/dashboard";
  const [editing, setEditing] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [linking, setLinking] = useState(false);
  const [busy, setBusy] = useState(false);
  // Buyers pick their demand in the request itself; linking later is for sellers' and suppliers' purchases. A request
  // added as a supply stays on that demand.
  const linkable = !buyer && !r.fromSupply && r.direction === "BUY" && (r.status === "PENDING" || (r.status === "ACCEPTED" && r.forStock && !r.receivedAt));

  async function act(action: "accept" | "withdraw") {
    setBusy(true);
    const result = await apiRequest<TradeRequest>("POST", `/api/trade-requests/${r.id}/${action}`, action === "accept" ? undefined : {});
    setBusy(false);
    if (!result.ok) return onError(result.errors.join(" "));
    if (action === "withdraw") return onChanged(r.fromSupply ? `Withdrew your request to ${r.trader.name}; its supply is cancelled.` : `Withdrew your request to ${r.trader.name}.`);
    const d = result.data;
    onChanged(
      d.fromSupply
        ? `${r.trader.name} agreed. The supply is now Agreed; mark it Supplied when it arrives.`
        : d.orderId
          ? `${r.trader.name} agreed. It's now an order to fill under Orders.`
          : d.pieceId
            ? `${r.trader.name} agreed. They're now a supplier on that order.`
            : d.supplyId
              ? `${r.trader.name} agreed. It's now a pending supply on that demand.`
              : `${r.trader.name} agreed. Receive it under My stocks → Incoming when it arrives, or link it to an order or stock demand here.`,
    );
  }

  return (
    <>
      {r.status !== "PENDING" ? (
        linkable ? <Button type="button" label="Link to demand" icon="pi pi-link" size="small" text onClick={() => setLinking(true)} disabled={busy} /> : null
      ) : (
        <span className="flex flex-wrap justify-content-end gap-1">
          {linkable && (
            <Button type="button" icon="pi pi-link" size="small" text aria-label="Change what it's for" tooltip="Change what it's for" tooltipOptions={{ position: "top" }} onClick={() => setLinking(true)} disabled={busy} />
          )}
          {r.traderOnAgriSync ? (
            // They're on AgriSync and answer it themselves, from their My requests.
            <small className="text-color-secondary align-self-center mr-2">Waiting for {r.trader.name} to respond</small>
          ) : (
            <>
              <Button type="button" label="Accepted" icon="pi pi-check" size="small" text onClick={() => act("accept")} loading={busy} disabled={busy} tooltip="They agreed" tooltipOptions={{ position: "top" }} />
              <Button type="button" label="Declined" icon="pi pi-times" size="small" text severity="danger" onClick={() => setDeclining(true)} disabled={busy} />
            </>
          )}
          <Button type="button" icon="pi pi-pencil" size="small" text aria-label="Edit" onClick={() => setEditing(true)} disabled={busy} />
          <Button type="button" icon="pi pi-undo" size="small" text severity="secondary" aria-label="Withdraw" tooltip="Withdraw" tooltipOptions={{ position: "top" }} onClick={() => act("withdraw")} disabled={busy} />
        </span>
      )}
      {editing && (
        <TradeRequestDialog
          direction={r.direction}
          request={r}
          traders={traders}
          products={products}
          orders={orders}
          demands={demands}
          buyer={buyer}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            onChanged(r.fromSupply ? "Request and its supply updated." : "Request updated.");
          }}
        />
      )}
      {linking && (
        <LinkDemandDialog kind="TRADE" request={r} orders={orders} demands={demands} onClose={() => setLinking(false)} onDone={(d) => (setLinking(false), onChanged(d))} />
      )}
      {declining && <DeclineDialog request={r} onClose={() => setDeclining(false)} onDone={(d) => (setDeclining(false), onChanged(d))} />}
    </>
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
