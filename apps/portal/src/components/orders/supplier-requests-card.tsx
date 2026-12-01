"use client";

import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dialog } from "primereact/dialog";
import { InputTextarea } from "primereact/inputtextarea";
import { Tag } from "primereact/tag";
import { useState } from "react";
import { apiRequest } from "@/lib/api";
import { formatLkr, type SellerOrder, type SupplyRequest } from "@/lib/types";
import { FormErrors } from "../form-errors";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { REQUEST_STATUS_ICONS, REQUEST_STATUS_LABELS, REQUEST_STATUS_SEVERITY, requestTotal } from "../supply-requests/request-utils";

/** Pending first (they need a decision), then newest. */
const byPriority = (a: SupplyRequest, b: SupplyRequest) =>
  Number(b.status === "PENDING") - Number(a.status === "PENDING") || b.createdAt.localeCompare(a.createdAt);

/**
 * Suppliers' requests from the suppliers' feed on one of the seller's orders. Accepting adds the supplier to the
 * order as a confirmed piece; rejecting tells them why, if the seller gives a reason.
 */
export function SupplierRequestsCard({
  order,
  requests,
  editable,
  onChanged,
}: {
  order: SellerOrder;
  requests: SupplyRequest[];
  /** The order can still take suppliers. */
  editable: boolean;
  onChanged: (message: string) => void;
}) {
  const [rejecting, setRejecting] = useState<SupplyRequest | null>(null);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const rows = [...requests].sort(byPriority);
  const pending = rows.filter((r) => r.status === "PENDING").length;
  const name = (r: SupplyRequest) => `${r.seller.firstName} ${r.seller.lastName}`;
  const qty = (n: number) => `${formatQty(n)} ${order.unit}`;

  async function accept(r: SupplyRequest) {
    setBusyId(r.id);
    setErrors([]);
    const result = await apiRequest<SupplyRequest>("POST", `/api/supply-requests/${r.id}/accept`, {});
    setBusyId(null);
    if (!result.ok) return setErrors(result.errors);
    onChanged(`${name(r)} is now supplying ${qty(r.quantity)} of this order.`);
  }

  async function reject() {
    if (!rejecting) return;
    setBusyId(rejecting.id);
    const result = await apiRequest<SupplyRequest>("POST", `/api/supply-requests/${rejecting.id}/reject`, { reason: reason.trim() });
    setBusyId(null);
    if (!result.ok) return setErrors(result.errors);
    const who = name(rejecting);
    setRejecting(null);
    setReason("");
    onChanged(`Rejected ${who}'s request.`);
  }

  return (
    <SectionCard
      title={
        <span>
          Supplier requests {pending > 0 && <Tag value={`${pending} awaiting you`} severity="warning" rounded className="ml-2" />}
        </span>
      }
      className="mt-3"
      flush
    >
      <p className="text-color-secondary m-0 px-4 pt-3 line-height-3">
        Offers from AgriSync suppliers who saw this order on the suppliers&apos; feed. Accepting one adds them to the order as a confirmed
        supplier at their price.
      </p>
      {errors.length > 0 && (
        <div className="px-4 pt-2">
          <FormErrors errors={errors} />
        </div>
      )}
      <DataTable value={rows} dataKey="id" size="small" className="app-table mt-2" emptyMessage="No supplier has requested this order yet.">
        <Column
          header="Supplier"
          body={(r: SupplyRequest) => (
            <span className="flex flex-column gap-1">
              <span className="font-medium">{name(r)}</span>
              {r.notes && <small className="text-color-secondary line-height-3">{r.notes}</small>}
            </span>
          )}
        />
        <Column
          header="Offer"
          body={(r: SupplyRequest) => (
            <span className="flex flex-column gap-1">
              <strong className="white-space-nowrap">{qty(r.quantity)}</strong>
              <small className="text-color-secondary white-space-nowrap">
                {formatLkr(r.unitPrice)} / {order.unit} · {formatLkr(requestTotal(r))}
              </small>
            </span>
          )}
        />
        <Column header="Delivery" body={(r: SupplyRequest) => <span className="white-space-nowrap">{formatDue(r.date, true)}</span>} />
        <Column
          header="Status"
          body={(r: SupplyRequest) => (
            <span className="flex flex-column gap-1 align-items-start">
              <Tag value={REQUEST_STATUS_LABELS[r.status]} icon={REQUEST_STATUS_ICONS[r.status]} severity={REQUEST_STATUS_SEVERITY[r.status]} className="white-space-nowrap" />
              {r.status === "PENDING" && r.overCommits && (
                <small className="text-orange-500 line-height-3">More than is left to assign ({qty(order.unassigned)})</small>
              )}
              {r.status === "REJECTED" && r.rejectReason && <small className="text-color-secondary line-height-3">“{r.rejectReason}”</small>}
            </span>
          )}
        />
        <Column
          header={<span className="p-hidden-accessible">Actions</span>}
          align="right"
          body={(r: SupplyRequest) =>
            r.status === "PENDING" ? (
              <span className="flex flex-wrap justify-content-end gap-1">
                <Button
                  type="button"
                  label="Accept"
                  icon="pi pi-check"
                  size="small"
                  text
                  onClick={() => accept(r)}
                  loading={busyId === r.id}
                  disabled={!!busyId || !editable || r.overCommits}
                  tooltip={r.overCommits ? "Free up quantity first: it's more than is left to assign." : undefined}
                  tooltipOptions={{ showOnDisabled: true, position: "top" }}
                />
                <Button
                  type="button"
                  label="Reject"
                  icon="pi pi-times"
                  size="small"
                  text
                  severity="danger"
                  onClick={() => {
                    setErrors([]);
                    setRejecting(r);
                  }}
                  disabled={!!busyId}
                />
              </span>
            ) : null
          }
        />
      </DataTable>

      {rejecting && (
        <Dialog
          visible
          modal
          draggable={false}
          style={{ width: "30rem" }}
          breakpoints={{ "640px": "95vw" }}
          header={`Reject ${name(rejecting)}'s request?`}
          onHide={() => !busyId && setRejecting(null)}
          footer={
            <div className="flex justify-content-end gap-2">
              <Button type="button" label="Keep it" severity="secondary" outlined onClick={() => setRejecting(null)} disabled={!!busyId} autoFocus />
              <Button type="button" label="Reject" severity="danger" onClick={reject} loading={!!busyId} />
            </div>
          }
        >
          <div className="flex flex-column gap-2">
            <p className="m-0 line-height-3">
              Their offer of {qty(rejecting.quantity)} at {formatLkr(rejecting.unitPrice)} / {order.unit} will be rejected.
            </p>
            <label htmlFor="reject-reason">Reason (optional, shown to the supplier)</label>
            <InputTextarea id="reject-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={300} autoResize />
          </div>
        </Dialog>
      )}
    </SectionCard>
  );
}
