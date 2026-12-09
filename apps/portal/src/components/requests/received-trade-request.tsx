"use client";

import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { InputTextarea } from "primereact/inputtextarea";
import { Tag } from "primereact/tag";
import { useState } from "react";
import { apiRequest } from "@/lib/api";
import { fullName, type ReceivedTradeRequest, type TradeRequestStatus } from "@/lib/types";
import { FormErrors } from "../form-errors";
import { formatQty } from "../supply-demand/demand-utils";

const LABELS: Record<TradeRequestStatus, string> = {
  PENDING: "Awaiting your review",
  ACCEPTED: "Accepted",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
  CANCELLED: "Cancelled",
};
const SEVERITY: Record<TradeRequestStatus, "warning" | "success" | "danger" | "secondary"> = {
  PENDING: "warning",
  ACCEPTED: "success",
  REJECTED: "danger",
  WITHDRAWN: "secondary",
  CANCELLED: "secondary",
};

/** A manual request sent to you: its status from your side. */
export function ReceivedTradeRequestStatus({ request: r }: { request: ReceivedTradeRequest }) {
  return (
    <span className="flex flex-column gap-1 align-items-start">
      <Tag value={LABELS[r.status]} severity={SEVERITY[r.status]} className="white-space-nowrap" />
      {r.status === "REJECTED" && r.rejectReason && <small className="text-color-secondary line-height-3">“{r.rejectReason}”</small>}
    </span>
  );
}

/** Accept or Reject (with a reason) a pending manual request someone sent you. */
export function ReceivedTradeRequestActions({ request: r, onChanged }: { request: ReceivedTradeRequest; onChanged: (detail: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  if (r.status !== "PENDING") return null;
  const who = fullName(r.from);
  const qty = `${formatQty(r.quantity)} ${r.unit}`;

  async function accept() {
    setBusy(true);
    setErrors([]);
    const result = await apiRequest("POST", `/api/trade-requests/received/${r.id}/accept`);
    setBusy(false);
    if (!result.ok) return setErrors(result.errors);
    onChanged(`Accepted ${who}'s request for ${qty} of ${r.product}.`);
  }

  async function reject() {
    setBusy(true);
    setErrors([]);
    const result = await apiRequest("POST", `/api/trade-requests/received/${r.id}/reject`, { reason: reason.trim() || null });
    setBusy(false);
    if (!result.ok) return setErrors(result.errors);
    setRejecting(false);
    onChanged(`Rejected ${who}'s request.`);
  }

  return (
    <>
      <span className="flex flex-column align-items-end gap-1">
        <span className="flex flex-wrap justify-content-end gap-1">
          <Button type="button" label="Accept" icon="pi pi-check" size="small" text onClick={accept} loading={busy && !rejecting} disabled={busy} />
          <Button type="button" label="Reject" icon="pi pi-times" size="small" text severity="danger" onClick={() => setRejecting(true)} disabled={busy} />
        </span>
        {errors.length > 0 && !rejecting && <small className="app-error-text text-right">{errors.join(" ")}</small>}
      </span>
      {rejecting && (
        <Dialog
          visible
          modal
          draggable={false}
          style={{ width: "28rem" }}
          breakpoints={{ "640px": "95vw" }}
          header={`Reject ${who}'s request?`}
          onHide={() => !busy && setRejecting(false)}
          footer={
            <div className="flex justify-content-end gap-2">
              <Button type="button" label="Cancel" severity="secondary" outlined onClick={() => setRejecting(false)} disabled={busy} />
              <Button type="button" label="Yes, reject" severity="danger" onClick={reject} loading={busy} />
            </div>
          }
        >
          <div className="flex flex-column gap-3">
            <FormErrors errors={errors} />
            <p className="m-0 line-height-3">
              {r.side === "BUYING" ? `They offered you ${qty} of ${r.product}.` : `They asked you for ${qty} of ${r.product}.`} They&apos;ll see it as declined
              {reason.trim() ? ", with your reason" : ""}.
            </p>
            <label htmlFor="reject-trade-reason">Reason (optional)</label>
            <InputTextarea id="reject-trade-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={500} autoResize />
          </div>
        </Dialog>
      )}
    </>
  );
}
