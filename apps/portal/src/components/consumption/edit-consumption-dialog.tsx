"use client";

import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import {
  CONSUMPTION_UNITS,
  type ConsumptionRow,
  calcSpent,
  formatLkr,
  PERIOD_LABELS,
  type Product,
} from "@/lib/types";
import { FormErrors } from "../form-errors";
import { fromIsoDate, normalizedStart, periodHint, toIsoDate } from "./period-dates";
import { productGroups } from "./product-options";

const UNIT_OPTIONS = CONSUMPTION_UNITS.map((u) => ({ label: u, value: u }));

/** Edit one entered record: date, product, quantity, unit, unit price (spent is calculated). The period type is fixed. */
export function EditConsumptionDialog({
  row,
  periodLabel,
  products,
  onClose,
  onSaved,
}: {
  row: ConsumptionRow;
  /** e.g. "28 Nov 2026" */
  periodLabel: string;
  products: Product[];
  onClose: () => void;
  onSaved: (row: ConsumptionRow) => void;
}) {
  // A record whose product was deleted has no productId; the user must pick one to change it.
  const [productId, setProductId] = useState<string | null>(row.productId);
  const [date, setDate] = useState<Date | null>(() => fromIsoDate(row.periodStart));
  const [quantity, setQuantity] = useState<number | null>(row.quantity);
  const [unit, setUnit] = useState(row.unit);
  // Records store the total; derive the unit price to edit it. Spent is only re-sent if quantity or price change,
  // so a rounded price (e.g. 1000 / 3) never alters the stored total by itself.
  const initialPrice = row.quantity > 0 ? Math.round((row.amountSpent / row.quantity) * 100) / 100 : 0;
  const [unitPrice, setUnitPrice] = useState<number | null>(initialPrice);
  const priceTouched = quantity !== row.quantity || unitPrice !== initialPrice;
  const amountSpent = priceTouched ? calcSpent(quantity, unitPrice) : row.amountSpent;
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = `edit-consumption-${row.id}`;
  const unitOf = new Map(products.map((p) => [p.id, p.unit]));
  // Compare normalized period starts, so picking another day in the same week/month isn't a change.
  const dateChanged = !!date && normalizedStart(row.period, toIsoDate(date)) !== row.periodStart;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!date) problems.push("Choose a date.");
    if (!quantity || quantity <= 0) problems.push("Quantity must be greater than 0.");
    if (unitPrice === null || unitPrice < 0) problems.push("Enter the unit price.");
    if (problems.length) return setErrors(problems);

    // Send only what changed.
    const changes: Record<string, unknown> = {};
    if (dateChanged) changes.date = toIsoDate(date!);
    if (productId && productId !== row.productId) changes.productId = productId;
    if (quantity !== row.quantity) changes.quantity = quantity;
    if (unit !== row.unit) changes.unit = unit;
    if (priceTouched && amountSpent !== row.amountSpent) changes.amountSpent = amountSpent;
    if (!Object.keys(changes).length) return onClose();

    setBusy(true);
    setErrors([]);
    const result = await apiRequest<ConsumptionRow>("PATCH", `/api/consumption/${row.id}`, changes);
    setBusy(false);
    if (result.ok) onSaved(result.data);
    else setErrors(result.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "34rem" }}
      breakpoints={{ "640px": "95vw" }}
      header="Edit record"
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="submit" form={formId} label={busy ? "Saving…" : "Save changes"} icon="pi pi-check" loading={busy} />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <div className="flex flex-column gap-2">
          <label htmlFor="edit-consumption-date">
            {PERIOD_LABELS[row.period]} ·{" "}
            {row.period === "DAILY" ? "Day" : row.period === "WEEKLY" ? "Any day in the week" : "Month"}
          </label>
          <Calendar
            inputId="edit-consumption-date"
            value={date}
            onChange={(e) => setDate((e.value as Date | null) ?? null)}
            view={row.period === "MONTHLY" ? "month" : "date"}
            dateFormat={row.period === "MONTHLY" ? "MM yy" : "dd M yy"}
            maxDate={new Date()}
            showIcon
            readOnlyInput
          />
          <small className="text-color-secondary">
            {periodHint(row.period, date)}
            {dateChanged && ` (was ${periodLabel})`}. To switch between daily, weekly and monthly, delete this record and
            add a new one.
          </small>
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="edit-consumption-product">Product</label>
          <Dropdown
            inputId="edit-consumption-product"
            value={productId}
            options={productGroups(products)}
            optionGroupLabel="label"
            optionGroupChildren="items"
            placeholder={row.productId ? "Choose a product" : `${row.product} (deleted product)`}
            filter
            emptyFilterMessage="No matching products"
            onChange={(e) => {
              setProductId(e.value as string);
              setUnit(unitOf.get(e.value as string) ?? unit);
            }}
          />
        </div>
        <div className="grid">
          <div className="col-12 sm:col-4 flex flex-column gap-2">
            <label htmlFor="edit-consumption-quantity">Quantity</label>
            <InputNumber
              inputId="edit-consumption-quantity"
              value={quantity}
              min={0}
              maxFractionDigits={3}
              onValueChange={(e) => setQuantity(e.value ?? null)}
              inputClassName="w-full"
            />
          </div>
          <div className="col-12 sm:col-3 flex flex-column gap-2">
            <label htmlFor="edit-consumption-unit">Unit</label>
            <Dropdown inputId="edit-consumption-unit" value={unit} options={UNIT_OPTIONS} onChange={(e) => setUnit(e.value)} />
          </div>
          <div className="col-12 sm:col-5 flex flex-column gap-2">
            <label htmlFor="edit-consumption-price">Unit price (Rs.)</label>
            <InputNumber
              inputId="edit-consumption-price"
              value={unitPrice}
              min={0}
              maxFractionDigits={2}
              placeholder={`per ${unit}`}
              onValueChange={(e) => setUnitPrice(e.value ?? null)}
              inputClassName="w-full"
            />
          </div>
        </div>
        <div className="app-record-period flex align-items-center justify-content-between gap-2">
          <span className="text-color-secondary">Spent (quantity × unit price)</span>
          <strong aria-live="polite">{amountSpent === null ? "—" : formatLkr(amountSpent)}</strong>
        </div>
      </form>
    </Dialog>
  );
}
