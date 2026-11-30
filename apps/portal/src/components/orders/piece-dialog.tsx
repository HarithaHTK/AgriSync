"use client";

import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Dialog } from "primereact/dialog";
import { InputNumber } from "primereact/inputnumber";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import { formatLkr, type OrderPiece, type SellerOrder } from "@/lib/types";
import { fromIsoDate, toIsoDate } from "../consumption/period-dates";
import { FormErrors } from "../form-errors";
import { formatQty, remainingOf } from "../supply-demand/demand-utils";

/** Add a supplier piece to `order` (no `piece`) or edit one. Quantity is in the order's unit. */
export function PieceDialog({
  order,
  piece,
  onClose,
  onSaved,
}: {
  order: SellerOrder;
  piece?: OrderPiece;
  onClose: () => void;
  onSaved: (o: SellerOrder) => void;
}) {
  /** What's left to assign, counting this piece as free when editing it. */
  const left = remainingOf(order.quantity, order.assigned - (piece && piece.status !== "CANCELLED" ? piece.quantity : 0));
  const [supplierName, setSupplierName] = useState(piece?.supplierName ?? "");
  const [supplierPhone, setSupplierPhone] = useState(piece?.supplierPhone ?? "");
  const [quantity, setQuantity] = useState<number | null>(piece ? piece.quantity : left > 0 ? left : null);
  const [unitPrice, setUnitPrice] = useState<number | null>(piece?.unitPrice ?? null);
  // New pieces default to collecting on the delivery day, or today if that's passed.
  const [date, setDate] = useState<Date | null>(() => {
    if (piece) return fromIsoDate(piece.date);
    const due = fromIsoDate(order.date);
    return due < new Date() ? new Date() : due;
  });
  const [notes, setNotes] = useState(piece?.notes ?? "");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "piece-form";

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!supplierName.trim()) problems.push("Enter the supplier's name.");
    if (!quantity || quantity <= 0) problems.push("Enter the quantity.");
    else if (quantity > left) problems.push(`Only ${formatQty(left)} ${order.unit} is left to assign.`);
    if (!date) problems.push("Choose the pickup day.");
    if (problems.length) return setErrors(problems);

    const body = {
      supplierName: supplierName.trim(),
      supplierPhone: supplierPhone.trim() || null,
      quantity,
      unitPrice,
      date: toIsoDate(date!),
      notes: notes.trim() || null,
    };
    setBusy(true);
    setErrors([]);
    const result = piece
      ? await apiRequest<SellerOrder>("PATCH", `/api/orders/${order.id}/pieces/${piece.id}`, body)
      : await apiRequest<SellerOrder>("POST", `/api/orders/${order.id}/pieces`, body);
    setBusy(false);
    if (result.ok) onSaved(result.data);
    else setErrors(result.errors);
  }

  const margin = quantity && unitPrice !== null ? (order.unitPrice - unitPrice) * quantity : null;

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "34rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={piece ? `Edit supplier · ${order.product}` : `Add supplier · ${order.product}`}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="submit" form={formId} label={busy ? "Saving…" : piece ? "Save changes" : "Add supplier"} icon="pi pi-check" loading={busy} />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <small className="text-color-secondary line-height-3">
          Order of {formatQty(order.quantity)} {order.unit} at {formatLkr(order.unitPrice)} / {order.unit}.{" "}
          {left > 0 ? `${formatQty(left)} ${order.unit} is left to assign to a supplier.` : "Everything is already assigned."}
        </small>
        <div className="grid">
          <div className="col-12 sm:col-7 flex flex-column gap-2">
            <label htmlFor="piece-supplier">Supplier</label>
            <InputText id="piece-supplier" value={supplierName} maxLength={100} placeholder="Supplier's name" onChange={(e) => setSupplierName(e.target.value)} />
          </div>
          <div className="col-12 sm:col-5 flex flex-column gap-2">
            <label htmlFor="piece-phone">Phone (optional)</label>
            <InputText id="piece-phone" value={supplierPhone} maxLength={30} inputMode="tel" placeholder="07X XXX XXXX" onChange={(e) => setSupplierPhone(e.target.value)} />
          </div>
        </div>
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="piece-quantity">Quantity ({order.unit})</label>
            <InputNumber inputId="piece-quantity" value={quantity} mode="decimal" maxFractionDigits={3} min={0} placeholder="0" onValueChange={(e) => setQuantity(e.value ?? null)} />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="piece-date">Pickup day</label>
            <Calendar inputId="piece-date" value={date} onChange={(e) => setDate((e.value as Date | null) ?? null)} dateFormat="dd M yy" showIcon readOnlyInput />
          </div>
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="piece-unit-price">Your cost (Rs. per {order.unit}, optional)</label>
          <InputNumber
            inputId="piece-unit-price"
            value={unitPrice}
            mode="decimal"
            minFractionDigits={2}
            maxFractionDigits={2}
            min={0}
            placeholder="0.00"
            onValueChange={(e) => setUnitPrice(e.value ?? null)}
          />
          {margin !== null && (
            <small className={margin < 0 ? "text-red-500" : "text-color-secondary"}>
              Margin on this piece: {formatLkr(Math.round(margin * 100) / 100)}
            </small>
          )}
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="piece-notes">Notes (optional)</label>
          <InputTextarea id="piece-notes" value={notes} rows={2} maxLength={500} autoResize onChange={(e) => setNotes(e.target.value)} />
        </div>
      </form>
    </Dialog>
  );
}
