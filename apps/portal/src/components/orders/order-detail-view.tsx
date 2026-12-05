"use client";

import { PLAN_RISK_TAG } from "../offers/offer-utils";
import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dialog } from "primereact/dialog";
import { Message } from "primereact/message";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import {
  type FeedPost,
  formatLkr,
  type OrderPiece,
  type OrderPieceStatus,
  type OrderStock,
  PERIOD_LABELS,
  type SellerOrder,
  type SellerOrderStatus,
  type SupplyRequest,
} from "@/lib/types";
import { ConfirmDeleteDialog } from "../confirm-delete-dialog";
import { formatPeriod } from "../consumption/period-dates";
import { DetailList } from "../detail-list";
import { AudienceDialog, audienceLabel, capitalize, ORDER_HINTS } from "../market/audience-picker";
import { SectionCard } from "../section-card";
import { formatDue, formatQty, SUPPLY_STATUS_LABELS, SUPPLY_STATUS_SEVERITY } from "../supply-demand/demand-utils";
import { Lines } from "../stock/seller-outgoing-panel";
import { ReceiveDialog } from "../stock/seller-incoming-panel";
import { AssignProgress } from "./assign-progress";
import { AssignStockDialog } from "./assign-stock-dialog";
import {
  buyerProblem,
  isOrderEditable,
  ORDER_STATUS_ICONS,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_SEVERITY,
  PIECE_STATUS_LABELS,
  PIECE_STATUS_SEVERITY,
} from "./order-utils";
import { PieceDialog } from "./piece-dialog";
import { SupplierRequestsCard } from "./supplier-requests-card";

/** Next steps offered for a piece in each status. */
const PIECE_ACTIONS: Record<OrderPieceStatus, { to: OrderPieceStatus; label: string; icon: string; severity?: "danger" }[]> = {
  PENDING: [
    { to: "CONFIRMED", label: "Confirm", icon: "pi pi-check" },
    { to: "RECEIVED", label: "Received", icon: "pi pi-download" },
    { to: "CANCELLED", label: "Cancel", icon: "pi pi-times", severity: "danger" },
  ],
  CONFIRMED: [
    { to: "RECEIVED", label: "Received", icon: "pi pi-download" },
    { to: "CANCELLED", label: "Cancel", icon: "pi pi-times", severity: "danger" },
  ],
  RECEIVED: [{ to: "CONFIRMED", label: "Not received", icon: "pi pi-undo" }],
  CANCELLED: [{ to: "PENDING", label: "Restore", icon: "pi pi-replay" }],
};

/** What a status change does, for the confirm dialog. */
const STATUS_CONFIRM: Partial<Record<SellerOrderStatus, { header: string; body: string; label: string; severity?: "danger" }>> = {
  DELIVERED: {
    header: "Mark this order delivered?",
    body: "It's also marked delivered in the buyer's records, which adds it to their consumption at your price. You can't change the order after this.",
    label: "Yes, delivered",
  },
  CANCELLED: {
    header: "Cancel this order?",
    body: "The buyer's records don't change, so let them know you can't supply it. You can't reopen a cancelled order.",
    label: "Yes, cancel order",
    severity: "danger",
  },
};

/**
 * One order: summary and status actions. Sellers (canSplit) also get cost and margin, the supplier pieces it's split
 * into, publishing the unassigned part to the suppliers' feed, and suppliers' requests from there.
 */
export function OrderDetailView({
  order: initial,
  canSplit,
  canStock = false,
  supplierRequests = [],
}: {
  order: SellerOrder;
  canSplit: boolean;
  /** Sellers: fill the order from their own lots, and receive pieces into stock. */
  canStock?: boolean;
  /** Suppliers' requests on this order. */
  supplierRequests?: SupplyRequest[];
}) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [order, setOrder] = useState(initial);
  const [editing, setEditing] = useState<OrderPiece | "new" | null>(null);
  const [deleting, setDeleting] = useState<OrderPiece | null>(null);
  const [confirming, setConfirming] = useState<SellerOrderStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const [marketDialog, setMarketDialog] = useState<"add" | "audience" | null>(null);
  const [assigning, setAssigning] = useState(false);
  const [receiving, setReceiving] = useState<OrderPiece | null>(null);
  // router.refresh() brings a fresh order from the server; take it over the local copy.
  useEffect(() => setOrder(initial), [initial]);

  const editable = isOrderEditable(order);
  const problem = buyerProblem(order);
  const open = order.status === "IN_PROGRESS" || order.status === "READY";

  function saved(o: SellerOrder, message: string) {
    setOrder(o);
    toast.current?.show({ severity: "success", summary: "Saved", detail: message, life: 4000 });
    router.refresh();
  }

  async function send(path: string, body: unknown, message: (o: SellerOrder) => string) {
    setBusy(true);
    const result = await apiRequest<SellerOrder>("PATCH", path, body);
    setBusy(false);
    if (!result.ok) {
      toast.current?.show({ severity: "error", summary: "Couldn't save", detail: result.errors.join(" "), life: 6000 });
      return false;
    }
    saved(result.data, message(result.data));
    return true;
  }

  const setStatus = async (status: SellerOrderStatus) => {
    if (await send(`/api/orders/${order.id}`, { status }, () => `The order is now ${ORDER_STATUS_LABELS[status].toLowerCase()}.`)) setConfirming(null);
  };
  const setPieceStatus = (p: OrderPiece, status: OrderPieceStatus) =>
    canStock && status === "RECEIVED" && p.status !== "CANCELLED" ? (setReceiving(p), Promise.resolve(true)) : send(`/api/orders/${order.id}/pieces/${p.id}`, { status }, () => `${p.supplierName}'s piece is now ${PIECE_STATUS_LABELS[status].toLowerCase()}.`);

  const confirm = confirming ? STATUS_CONFIRM[confirming] : undefined;

  function notify(message: string) {
    toast.current?.show({ severity: "success", summary: "Saved", detail: message, life: 4000 });
    router.refresh();
  }


  async function takeBack(a: OrderStock) {
    setBusy(true);
    const result = await apiRequest<SellerOrder>("POST", `/api/orders/${order.id}/stock/${a.id}/cancel`, {});
    setBusy(false);
    if (!result.ok) {
      toast.current?.show({ severity: "error", summary: "Couldn't take it back", detail: result.errors.join(" "), life: 6000 });
      return;
    }
    saved(result.data, `${formatQty(a.quantity)} ${order.unit} went back into ${a.lines.map((l) => l.lotCode).join(", ")}.`);
  }

  async function unpublish() {
    if (!order.post) return;
    setBusy(true);
    const result = await apiRequest<null>("DELETE", `/api/feed/${order.post.id}`);
    setBusy(false);
    if (!result.ok) {
      toast.current?.show({ severity: "error", summary: "Couldn't remove", detail: result.errors.join(" "), life: 6000 });
      return;
    }
    setConfirmUnpublish(false);
    notify("Removed the order from the market. Pending requests on it were cancelled.");
  }

  return (
    <>
      <Toast ref={toast} />
      {problem && <Message severity="warn" text={problem} className="w-full justify-content-start mb-3" />}

      <div className="grid">
        <div className={canSplit ? "col-12 lg:col-7" : "col-12"}>
          <SectionCard
            title={
              <span className="flex align-items-center gap-2">
                Order
                <Tag value={ORDER_STATUS_LABELS[order.status]} icon={ORDER_STATUS_ICONS[order.status]} severity={ORDER_STATUS_SEVERITY[order.status]} />
              </span>
            }
            actions={
              open && (
                <>
                  {order.status === "IN_PROGRESS" ? (
                    <Button type="button" label="Mark ready" icon="pi pi-box" size="small" outlined onClick={() => setStatus("READY")} disabled={busy} />
                  ) : (
                    <Button type="button" label="Back to in progress" icon="pi pi-undo" size="small" text onClick={() => setStatus("IN_PROGRESS")} disabled={busy} />
                  )}
                  <Button type="button" label="Mark delivered" icon="pi pi-check" size="small" onClick={() => setConfirming("DELIVERED")} disabled={busy || !!problem} />
                  <Button type="button" icon="pi pi-ban" size="small" text severity="danger" aria-label="Cancel order" tooltip="Cancel order" onClick={() => setConfirming("CANCELLED")} disabled={busy} />
                </>
              )
            }
            className="h-full"
          >
            <DetailList
              items={[
                {
                  label: "Buyer",
                  value:
                    order.source === "MANUAL" ? (
                      <span className="flex align-items-center gap-2 flex-wrap">
                        {order.buyerName}
                        {order.trader?.phone && (
                          <a href={`tel:${order.trader.phone}`} className="text-color-secondary text-sm no-underline">
                            <i className="pi pi-phone text-xs mr-1" />
                            {order.trader.phone}
                          </a>
                        )}
                        <Tag value="Off-market" icon="pi pi-user" severity="secondary" rounded className="text-xs" />
                      </span>
                    ) : (
                      order.buyerName
                    ),
                },
                ...(order.source === "MANUAL"
                  ? []
                  : [
                      {
                        label: "Demand",
                        value: `${PERIOD_LABELS[order.period]} · ${formatPeriod(order)}${order.portionDueDate ? ` · portion due ${formatDue(order.portionDueDate)}` : ""}`,
                      },
                    ]),
                { label: "Quantity", value: `${formatQty(order.quantity)} ${order.unit}` },
                { label: "Buyer's price", value: `${formatLkr(order.unitPrice)} / ${order.unit}` },
                { label: "Deliver on", value: formatDue(order.date, true) },
                ...(order.planRisk
                  ? [
                      {
                        label: "Crop",
                        value: (
                          <Tag
                            value={PLAN_RISK_TAG[order.planRisk].label}
                            title={PLAN_RISK_TAG[order.planRisk].title}
                            icon="pi pi-exclamation-triangle"
                            severity="danger"
                          />
                        ),
                      },
                    ]
                  : []),
                ...(order.source === "MANUAL"
                  ? []
                  : order.buyerPieceStatus
                    ? [
                        {
                          label: "On the seller's order",
                          value: <Tag value={PIECE_STATUS_LABELS[order.buyerPieceStatus]} severity={PIECE_STATUS_SEVERITY[order.buyerPieceStatus]} />,
                        },
                      ]
                    : [
                      {
                        label: "In the buyer's records",
                        value: order.buyerSupplyStatus ? (
                          <Tag value={SUPPLY_STATUS_LABELS[order.buyerSupplyStatus]} severity={SUPPLY_STATUS_SEVERITY[order.buyerSupplyStatus]} />
                        ) : (
                          <span className="text-color-secondary">Removed</span>
                        ),
                      },
                    ]),
                ...(order.deliveredAt ? [{ label: "Delivered", value: new Date(order.deliveredAt).toLocaleString() }] : []),
              ]}
            />
          </SectionCard>
        </div>
        {canSplit && (
        <div className="col-12 lg:col-5">
          <SectionCard title="Cost & margin" className="h-full">
            <DetailList
              items={[
                { label: "Revenue", value: formatLkr(order.revenue) },
                { label: "Supplier cost", value: `${formatLkr(order.cost)}${order.costIncomplete ? " *" : ""}` },
                {
                  label: "Margin",
                  value: <strong className={order.margin < 0 ? "text-red-500" : ""}>{formatLkr(order.margin)}</strong>,
                },
                {
                  label: "Not assigned",
                  value: order.unassigned > 0 ? `${formatQty(order.unassigned)} ${order.unit}` : <span className="text-color-secondary">None</span>,
                },
              ]}
            />
            {order.costIncomplete && <small className="text-color-secondary line-height-3">* Some suppliers have no cost yet.</small>}
            {order.unassigned > 0 && (
              <small className="block text-color-secondary line-height-3 mt-2">
                Unassigned quantity counts as your own stock, at no cost.
              </small>
            )}
          </SectionCard>
        </div>
        )}
      </div>

      {canSplit && (
      <>
      <SectionCard
        title="Suppliers"
        actions={
          <>
            {order.post ? (
              <>
                <Tag
                  value={order.post.status === "OPEN" ? "On market" : "Market post closed"}
                  icon="pi pi-megaphone"
                  severity={order.post.status === "OPEN" ? "info" : "secondary"}
                />
                {order.post.status === "OPEN" && (
                  <Button
                    type="button"
                    icon="pi pi-users"
                    size="small"
                    rounded
                    text
                    aria-label="Change who sees it"
                    tooltip="Change who sees it"
                    tooltipOptions={{ position: "top" }}
                    onClick={() => setMarketDialog("audience")}
                    disabled={busy}
                  />
                )}
                <Button type="button" label="Remove from market" icon="pi pi-eye-slash" size="small" text severity="secondary" onClick={() => setConfirmUnpublish(true)} disabled={busy} />
              </>
            ) : (
              editable &&
              order.unassigned > 0 && (
                <Button
                  type="button"
                  label="Add to market"
                  icon="pi pi-megaphone"
                  size="small"
                  outlined
                  onClick={() => setMarketDialog("add")}
                  disabled={busy}
                  tooltip="Choose who sees what's not assigned yet and can offer to supply it"
                  tooltipOptions={{ position: "top" }}
                />
              )
            )}
            {editable && canStock && (
              <Button
                type="button"
                label="Assign from stock"
                icon="pi pi-box"
                size="small"
                outlined
                onClick={() => setAssigning(true)}
                disabled={order.unassigned <= 0 || busy}
                tooltip="Fill the order from your own lots (batches)"
                tooltipOptions={{ position: "top" }}
              />
            )}
            {editable && (
              <Button type="button" label="Add supplier" icon="pi pi-plus" size="small" onClick={() => setEditing("new")} disabled={order.unassigned <= 0} />
            )}
          </>
        }
        className="mt-3"
        flush
      >
        <div className="px-4 py-3 flex flex-column gap-2">
          <AssignProgress o={order} />
          <small className="text-color-secondary line-height-3">
            Split the order across smaller suppliers: add ones you know, or add what&apos;s not assigned to the market for suppliers and accept
            their offers below.{canStock ? " Or fill it from your own stock, batch by batch." : ""} Pieces that aren&apos;t cancelled
            {canStock ? " and stock from your lots" : ""} can add up to the order quantity.
          </small>
        </div>
        <DataTable value={order.pieces} dataKey="id" size="small" className="app-table" emptyMessage="No suppliers yet. Add one to start sourcing this order.">
          <Column
            header="Supplier"
            body={(p: OrderPiece) => (
              <span className="flex flex-column gap-1">
                <span className="flex align-items-center gap-2 flex-wrap">
                  <span className="font-medium">{p.supplierName}</span>
                  {p.supplierUserId && <Tag value="AgriSync supplier" icon="pi pi-verified" severity="success" rounded className="text-xs" />}
                  {p.lotCode && (
                    <Tag
                      value={`In stock · ${p.lotCode}`}
                      icon="pi pi-box"
                      severity="info"
                      rounded
                      className="text-xs"
                      title="Received into your stock; it counts toward the order through the stock assigned from this lot"
                    />
                  )}
                </span>
                {p.supplierPhone && (
                  <a href={`tel:${p.supplierPhone}`} className="text-color-secondary text-sm no-underline">
                    <i className="pi pi-phone text-xs mr-1" />
                    {p.supplierPhone}
                  </a>
                )}
                {p.notes && <small className="text-color-secondary line-height-3">{p.notes}</small>}
              </span>
            )}
          />
          <Column
            header="Quantity"
            body={(p: OrderPiece) => (
              <span className="flex flex-column gap-1">
                <strong className="white-space-nowrap">
                  {formatQty(p.quantity)} {order.unit}
                </strong>
                <small className="text-color-secondary white-space-nowrap">
                  {p.unitPrice === null ? "No cost yet" : `${formatLkr(p.unitPrice)} / ${order.unit} · ${formatLkr(Math.round(p.quantity * p.unitPrice * 100) / 100)}`}
                </small>
              </span>
            )}
          />
          <Column header="Pickup" body={(p: OrderPiece) => <span className="white-space-nowrap">{formatDue(p.date, true)}</span>} />
          <Column
            header="Status"
            body={(p: OrderPiece) => <Tag value={PIECE_STATUS_LABELS[p.status]} severity={PIECE_STATUS_SEVERITY[p.status]} className="white-space-nowrap" />}
          />
          <Column
            header={<span className="p-hidden-accessible">Actions</span>}
            align="right"
            body={(p: OrderPiece) =>
              !editable ? null : (
                <span className="flex flex-wrap justify-content-end gap-1">
                  {PIECE_ACTIONS[p.status].map((a) => (
                    <Button key={a.to} type="button" label={a.label} icon={a.icon} size="small" text severity={a.severity} onClick={() => setPieceStatus(p, a.to)} disabled={busy} />
                  ))}
                  <Button type="button" icon="pi pi-pencil" size="small" text aria-label="Edit" onClick={() => setEditing(p)} disabled={busy} />
                  <Button type="button" icon="pi pi-trash" size="small" text severity="danger" aria-label="Delete" onClick={() => setDeleting(p)} disabled={busy} />
                </span>
              )
            }
          />
        </DataTable>
      </SectionCard>

      {(order.post || supplierRequests.length > 0) && (
        <SupplierRequestsCard order={order} requests={supplierRequests} editable={editable} onChanged={notify} />
      )}
      </>
      )}

      {canStock && (order.stock.length > 0 || (editable && order.unassigned > 0)) && (
        <SectionCard
          title="From your stock"
          className="mt-3"
          flush
          actions={
            // Without the Suppliers card (buyers), Assign from stock lives here.
            !canSplit && editable ? (
              <Button
                type="button"
                label="Assign from stock"
                icon="pi pi-box"
                size="small"
                outlined
                onClick={() => setAssigning(true)}
                disabled={order.unassigned <= 0 || busy}
                tooltip="Fill the order from your own lots (batches)"
                tooltipOptions={{ position: "top" }}
              />
            ) : undefined
          }
        >
          <DataTable
            value={order.stock}
            dataKey="id"
            size="small"
            className="app-table"
            emptyMessage="No stock assigned. Use Assign from stock to fill this order from your lots."
          >
            <Column
              header="Assigned"
              body={(a: OrderStock) => (
                <span className="flex flex-column gap-1">
                  <strong className="white-space-nowrap">
                    {formatQty(a.quantity)} {order.unit}
                  </strong>
                  <small className="text-color-secondary" style={{ fontFamily: "ui-monospace, Menlo, monospace" }}>
                    {a.code}
                  </small>
                </span>
              )}
            />
            <Column header="Batches" body={(a: OrderStock) => <Lines lines={a.lines} unit={order.unit} />} />
            <Column
              header={<span className="p-hidden-accessible">Actions</span>}
              align="right"
              body={(a: OrderStock) =>
                editable ? (
                  <Button type="button" label="Take back" icon="pi pi-undo" size="small" text severity="secondary" onClick={() => takeBack(a)} disabled={busy} />
                ) : (
                  <Tag value={order.status === "DELIVERED" ? "Released" : "Outgoing"} severity={order.status === "DELIVERED" ? "success" : "info"} />
                )
              }
            />
          </DataTable>
        </SectionCard>
      )}

      {marketDialog === "add" && (
        <AudienceDialog
          title="Add to the market?"
          initial={["SUPPLIER"]}
          hints={ORDER_HINTS}
          droppable={[]}
          saveLabel="Add to market"
          onSave={(visibleTo) => apiRequest<FeedPost>("POST", "/api/feed/orders", { orderId: order.id, visibleTo })}
          onClose={() => setMarketDialog(null)}
          onSaved={(visibleTo) => {
            setMarketDialog(null);
            notify(`${capitalize(audienceLabel(visibleTo))} can now see the ${formatQty(order.unassigned)} ${order.unit} you still need and offer to supply it.`);
          }}
        >
          <p className="m-0 line-height-3 text-color-secondary">
            They see the {formatQty(order.unassigned)} {order.unit} of {order.product} not assigned to a supplier yet, and when you need it. The
            post follows the order as suppliers are added, and you can change who sees it or remove it at any time.
          </p>
        </AudienceDialog>
      )}
      {marketDialog === "audience" && order.post && (
        <AudienceDialog
          title={`Who sees ${order.product}?`}
          initial={order.post.visibleTo}
          hints={ORDER_HINTS}
          onSave={(visibleTo) => apiRequest<FeedPost>("PATCH", `/api/feed/${order.post!.id}`, { visibleTo })}
          onClose={() => setMarketDialog(null)}
          onSaved={(visibleTo, dropped) => {
            setMarketDialog(null);
            notify(
              `${capitalize(audienceLabel(visibleTo))} can now see this order.` +
                (dropped.length ? ` Pending requests from ${audienceLabel(dropped)} on it were cancelled.` : ""),
            );
          }}
        />
      )}
      {confirmUnpublish && (
        <Dialog
          visible
          modal
          draggable={false}
          style={{ width: "28rem" }}
          breakpoints={{ "640px": "95vw" }}
          header="Remove from the market?"
          onHide={() => !busy && setConfirmUnpublish(false)}
          footer={
            <div className="flex justify-content-end gap-2">
              <Button type="button" label="Keep it" severity="secondary" outlined onClick={() => setConfirmUnpublish(false)} disabled={busy} autoFocus />
              <Button type="button" label="Yes, remove" severity="danger" onClick={unpublish} loading={busy} />
            </div>
          }
        >
          <p className="m-0 line-height-3">
            Suppliers will no longer see this order, and their pending requests on it are cancelled. Suppliers you&apos;ve already accepted stay
            on the order. You can add it to the market again later.
          </p>
        </Dialog>
      )}

      {assigning && (
        <AssignStockDialog
          order={order}
          onClose={() => setAssigning(false)}
          onAssigned={(detail) => {
            setAssigning(false);
            notify(detail);
          }}
        />
      )}
      {receiving && (
        <ReceiveDialog
          item={{
            kind: "PIECE",
            id: receiving.id,
            product: order.product,
            unit: order.unit,
            quantity: receiving.quantity,
            supplierName: receiving.supplierName,
            orderBuyer: order.buyerName,
          }}
          onClose={() => setReceiving(null)}
          onReceived={(r) => {
            setReceiving(null);
            notify(
              r.lotCode
                ? `Received ${receiving.supplierName}'s piece into stock as ${r.lotCode}. Record its quality check under My stocks.`
                : `${receiving.supplierName}'s piece is received. It goes to the buyer with the order.`,
            );
          }}
        />
      )}

      {editing && (
        <PieceDialog
          order={order}
          piece={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={(o) => {
            const name = editing === "new" ? "Supplier added." : "Supplier updated.";
            setEditing(null);
            saved(o, name);
          }}
        />
      )}

      {deleting && (
        <ConfirmDeleteDialog
          header="Remove this supplier?"
          confirmLabel="Yes, remove"
          endpoint={`/api/orders/${order.id}/pieces/${deleting.id}`}
          summary={[
            { label: "Supplier", value: deleting.supplierName },
            { label: "Quantity", value: `${formatQty(deleting.quantity)} ${order.unit}` },
          ]}
          note="Its quantity goes back to unassigned. To keep a record of it, cancel the piece instead."
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null);
            toast.current?.show({ severity: "success", summary: "Removed", detail: `Removed ${deleting.supplierName}.`, life: 4000 });
            router.refresh();
          }}
        >
          {deleting.supplierName}&apos;s piece will be removed from this order.
        </ConfirmDeleteDialog>
      )}

      {confirming && confirm && (
        <Dialog
          visible
          modal
          draggable={false}
          style={{ width: "30rem" }}
          breakpoints={{ "640px": "95vw" }}
          header={confirm.header}
          onHide={() => !busy && setConfirming(null)}
          footer={
            <div className="flex justify-content-end gap-2">
              <Button type="button" label="Not now" severity="secondary" outlined onClick={() => setConfirming(null)} disabled={busy} autoFocus />
              <Button type="button" label={confirm.label} severity={confirm.severity} onClick={() => setStatus(confirming)} loading={busy} />
            </div>
          }
        >
          <p className="m-0 line-height-3">
            {order.source === "MANUAL"
              ? confirming === "DELIVERED"
                ? "It's marked delivered in your records, and stock assigned from your lots moves to Released. You can't change the order after this."
                : "Let the buyer know you can't supply it. Stock assigned from your lots goes back into them. You can't reopen a cancelled order."
              : confirm.body}
          </p>
          {confirming === "DELIVERED" && order.unassigned > 0 && (
            <p className="mt-3 mb-0 line-height-3 text-color-secondary">
              {formatQty(order.unassigned)} {order.unit} isn&apos;t assigned to a supplier or your stock.
              {canStock ? " Assign it from your stock first to keep batch records." : " That's fine if it came from your own stock."}
            </p>
          )}
        </Dialog>
      )}
    </>
  );
}
