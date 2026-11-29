"use client";

import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import { CONSUMPTION_UNITS, type ConsumptionRow, PERIOD_LABELS, type Product } from "@/lib/types";
import { FormErrors } from "../form-errors";
import { productGroups } from "./product-options";

const UNIT_OPTIONS = CONSUMPTION_UNITS.map((u) => ({ label: u, value: u }));

/** Edit one entered record: product, quantity, unit, amount spent. The period itself can't change. */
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
  const [quantity, setQuantity] = useState<number | null>(row.quantity);
  const [unit, setUnit] = useState(row.unit);
  const [amountSpent, setAmountSpent] = useState<number | null>(row.amountSpent);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = `edit-consumption-${row.id}`;
  const unitOf = new Map(products.map((p) => [p.id, p.unit]));

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!quantity || quantity <= 0) problems.push("Quantity must be greater than 0.");
    if (amountSpent === null || amountSpent < 0) problems.push("Enter the amount spent.");
    if (problems.length) return setErrors(problems);

    // Send only what changed.
    const changes: Record<string, unknown> = {};
    if (productId && productId !== row.productId) changes.productId = productId;
    if (quantity !== row.quantity) changes.quantity = quantity;
    if (unit !== row.unit) changes.unit = unit;
    if (amountSpent !== row.amountSpent) changes.amountSpent = amountSpent;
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
        <div className="app-record-period flex align-items-center gap-2">
          <i className="pi pi-calendar text-color-secondary" aria-hidden />
          <span>
            {PERIOD_LABELS[row.period]} · <strong>{periodLabel}</strong>
          </span>
          <small className="text-color-secondary ml-auto">Period can&apos;t be changed</small>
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
            <label htmlFor="edit-consumption-amount">Spent (Rs.)</label>
            <InputNumber
              inputId="edit-consumption-amount"
              value={amountSpent}
              min={0}
              maxFractionDigits={2}
              onValueChange={(e) => setAmountSpent(e.value ?? null)}
              inputClassName="w-full"
            />
          </div>
        </div>
      </form>
    </Dialog>
  );
}
