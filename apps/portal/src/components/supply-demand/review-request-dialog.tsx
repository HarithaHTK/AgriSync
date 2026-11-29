"use client";

import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { InputTextarea } from "primereact/inputtextarea";
import { Message } from "primereact/message";
import { useState } from "react";
import { apiRequest } from "@/lib/api";
import { type Demand, formatLkr, type SupplyRequest } from "@/lib/types";
import { DetailList } from "../detail-list";
import { FormErrors } from "../form-errors";
import { requestTotal } from "../supply-requests/request-utils";
import { formatDue, formatQty, remainingOf } from "./demand-utils";

/**
 * Accept a seller's request (adds it as a Pending supply) or reject it with an optional reason.
 * Accepting more than is still not arranged needs a second, explicit "Accept anyway".
 */
export function ReviewRequestDialog({
  request: r,
  demand,
  mode,
  onClose,
  onDone,
}: {
  request: SupplyRequest;
  demand: Demand;
  mode: "accept" | "reject";
  onClose: () => void;
  onDone: (r: SupplyRequest) => void;
}) {
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  /** Set when accepting would over-commit: from the list's flag, or after the server refused (409). */
  const [overWarning, setOverWarning] = useState<string | null>(null);
  const seller = `${r.seller.firstName} ${r.seller.lastName}`;
  const qty = (n: number) => `${formatQty(n)} ${r.unit}`;
  const portion = demand.portions.find((p) => p.id === r.portionId);
  const notArranged = portion ? remainingOf(portion.quantity, portion.committed) : remainingOf(demand.quantity, demand.committed);
  const warning =
    overWarning ??
    (r.overCommits
      ? `Only ${qty(notArranged)} of ${portion ? "this portion" : "this demand"} isn't arranged with a supplier yet (pending supplies included). Accepting ${qty(r.quantity)} would take it over.`
      : null);

  async function submit(force = false) {
    setBusy(true);
    setErrors([]);
    const result =
      mode === "accept"
        ? await apiRequest<SupplyRequest>("POST", `/api/supply-requests/${r.id}/accept`, { force })
        : await apiRequest<SupplyRequest>("POST", `/api/supply-requests/${r.id}/reject`, { reason: reason.trim() || undefined });
    setBusy(false);
    if (result.ok) return onDone(result.data);
    if (mode === "accept" && !force && result.errors.some((m) => m.includes("Accept anyway"))) return setOverWarning(result.errors.join(" "));
    setErrors(result.errors);
  }

  const accept = mode === "accept";
  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "32rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={accept ? `Accept ${seller}'s request?` : `Reject ${seller}'s request?`}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          {accept ? (
            <Button
              type="button"
              icon="pi pi-check"
              label={busy ? "Accepting…" : warning ? "Accept anyway" : "Accept request"}
              severity={warning ? "warning" : "success"}
              onClick={() => submit(!!warning)}
              loading={busy}
              autoFocus
            />
          ) : (
            <Button type="button" icon="pi pi-times" label={busy ? "Rejecting…" : "Reject request"} severity="danger" onClick={() => submit()} loading={busy} />
          )}
        </div>
      }
    >
      <div className="flex flex-column gap-3">
        <FormErrors errors={errors} />
        {accept && warning && <Message severity="warn" text={warning} className="w-full justify-content-start" />}
        <DetailList
          items={[
            { label: "Seller", value: seller },
            { label: "Product", value: r.portionDueDate ? `${r.product} · portion due ${formatDue(r.portionDueDate)}` : r.product },
            { label: "Quantity", value: <strong>{qty(r.quantity)}</strong> },
            { label: "Price", value: `${formatLkr(r.unitPrice)} / ${r.unit} · total ${formatLkr(requestTotal(r))}` },
            { label: "Delivery", value: formatDue(r.date, true) },
            ...(r.notes ? [{ label: "Message", value: r.notes }] : []),
          ]}
        />
        {accept ? (
          <p className="m-0 line-height-3 text-color-secondary">
            It&apos;s added to the Supply tab as a <strong>Pending</strong> supply from {seller}. Change its status to Agreed or Supplied
            there as the deal goes ahead. {seller} sees that you accepted.
          </p>
        ) : (
          <div className="flex flex-column gap-2">
            <label htmlFor="reject-reason">Reason (optional, shown to the seller)</label>
            <InputTextarea
              id="reject-reason"
              value={reason}
              rows={2}
              maxLength={300}
              autoResize
              placeholder="e.g. price is too high, or already arranged"
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        )}
      </div>
    </Dialog>
  );
}
