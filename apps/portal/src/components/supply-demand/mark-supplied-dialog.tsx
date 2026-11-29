"use client";

import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Dialog } from "primereact/dialog";
import { InputNumber } from "primereact/inputnumber";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import { formatLkr, type Supply } from "@/lib/types";
import { fromIsoDate, toIsoDate } from "../consumption/period-dates";
import { FormErrors } from "../form-errors";
import { formatDue, formatQty } from "./demand-utils";

/**
 * Confirms a supply was delivered: asks for the day it arrived and its unit price, then marks it SUPPLIED,
 * which adds a daily consumption record and logs that day's price.
 */
export function MarkSuppliedDialog({
  supply,
  onClose,
  onSaved,
}: {
  supply: Supply;
  onClose: () => void;
  onSaved: (s: Supply) => void;
}) {
  const today = new Date();
  const [date, setDate] = useState<Date | null>(() => (supply.date > toIsoDate(today) ? today : fromIsoDate(supply.date)));
  const [unitPrice, setUnitPrice] = useState<number | null>(supply.unitPrice);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "mark-supplied-form";
  const total = unitPrice === null ? null : Math.round(unitPrice * supply.quantity * 100) / 100;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!date) problems.push("Choose the day it was supplied.");
    if (unitPrice === null || unitPrice < 0) problems.push("Enter the unit price.");
    if (problems.length) return setErrors(problems);
    setBusy(true);
    setErrors([]);
    const result = await apiRequest<Supply>("PATCH", `/api/supplies/${supply.id}/status`, {
      status: "SUPPLIED",
      date: toIsoDate(date!),
      unitPrice,
    });
    setBusy(false);
    if (result.ok) onSaved(result.data);
    else setErrors(result.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "30rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={`Mark as supplied · ${supply.supplierName}`}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="submit" form={formId} label={busy ? "Saving…" : "Mark as supplied"} icon="pi pi-check" loading={busy} />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="mark-supplied-date">Supplied on</label>
            <Calendar
              inputId="mark-supplied-date"
              value={date}
              onChange={(e) => setDate((e.value as Date | null) ?? null)}
              dateFormat="dd M yy"
              maxDate={today}
              showIcon
              readOnlyInput
            />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="mark-supplied-price">Unit price (Rs. per {supply.unit})</label>
            <InputNumber
              inputId="mark-supplied-price"
              value={unitPrice}
              mode="decimal"
              minFractionDigits={2}
              maxFractionDigits={2}
              min={0}
              placeholder="0.00"
              autoFocus={supply.unitPrice === null}
              onValueChange={(e) => setUnitPrice(e.value ?? null)}
            />
          </div>
        </div>
        <small className="text-color-secondary line-height-3">
          This adds a daily consumption record of{" "}
          <strong>
            {formatQty(supply.quantity)} {supply.unit} of {supply.product}
          </strong>
          {total !== null && (
            <>
              {" "}
              (<strong>{formatLkr(total)}</strong>)
            </>
          )}
          {date ? ` on ${formatDue(toIsoDate(date), true)}` : ""} and logs that day&apos;s price for {supply.product}. A price
          you set by hand for that day is kept. Changing the status back later removes the consumption record.
        </small>
      </form>
    </Dialog>
  );
}
