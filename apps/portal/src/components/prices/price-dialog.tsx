"use client";

import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import { CONSUMPTION_UNITS, type Product, type ProductPrice } from "@/lib/types";
import { fromIsoDate, toIsoDate } from "../consumption/period-dates";
import { productGroups } from "../consumption/product-options";
import { FormErrors } from "../form-errors";

const UNIT_OPTIONS = CONSUMPTION_UNITS.map((u) => ({ label: u, value: u }));

/** Add a price (no `price`) or edit one. The product is fixed when editing; saving marks the price Manual. */
export function PriceDialog({
  price,
  products,
  onClose,
  onSaved,
}: {
  price?: ProductPrice;
  products: Product[];
  onClose: () => void;
  onSaved: (p: ProductPrice) => void;
}) {
  const [productId, setProductId] = useState<string | null>(price?.productId ?? null);
  const [date, setDate] = useState<Date | null>(() => (price ? fromIsoDate(price.date) : new Date()));
  const [unit, setUnit] = useState(price?.unit ?? "kg");
  const [unitPrice, setUnitPrice] = useState<number | null>(price?.unitPrice ?? null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "price-form";
  const unitOf = new Map(products.map((p) => [p.id, p.unit]));

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!productId) problems.push("Choose a product.");
    if (!date) problems.push("Choose a date.");
    if (unitPrice === null || unitPrice < 0) problems.push("Enter the unit price.");
    if (problems.length) return setErrors(problems);

    const iso = toIsoDate(date!);
    let result;
    if (price) {
      const changes: Record<string, unknown> = {};
      if (iso !== price.date) changes.date = iso;
      if (unit !== price.unit) changes.unit = unit;
      if (unitPrice !== price.unitPrice) changes.unitPrice = unitPrice;
      if (!Object.keys(changes).length) return onClose();
      setBusy(true);
      setErrors([]);
      result = await apiRequest<ProductPrice>("PATCH", `/api/prices/${price.id}`, changes);
    } else {
      setBusy(true);
      setErrors([]);
      result = await apiRequest<ProductPrice>("POST", "/api/prices", { productId, date: iso, unit, unitPrice });
    }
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
      header={price ? `Edit price · ${price.product}` : "Add price"}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button
            type="submit"
            form={formId}
            label={busy ? "Saving…" : price ? "Save changes" : "Add price"}
            icon="pi pi-check"
            loading={busy}
          />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <div className="flex flex-column gap-2">
          <label htmlFor="price-product">Product</label>
          <Dropdown
            inputId="price-product"
            value={productId}
            options={productGroups(products)}
            optionGroupLabel="label"
            optionGroupChildren="items"
            placeholder={products.length ? "Choose a product" : "No products yet"}
            filter
            emptyFilterMessage="No matching products"
            disabled={!!price}
            onChange={(e) => {
              setProductId(e.value as string);
              setUnit(unitOf.get(e.value as string) ?? unit);
            }}
          />
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="price-date">Day</label>
          <Calendar
            inputId="price-date"
            value={date}
            onChange={(e) => setDate((e.value as Date | null) ?? null)}
            dateFormat="dd M yy"
            maxDate={new Date()}
            showIcon
            readOnlyInput
          />
        </div>
        <div className="grid">
          <div className="col-12 sm:col-8 flex flex-column gap-2">
            <label htmlFor="price-unit-price">Unit price (Rs.)</label>
            <InputNumber
              inputId="price-unit-price"
              value={unitPrice}
              mode="decimal"
              minFractionDigits={2}
              maxFractionDigits={2}
              min={0}
              placeholder="0.00"
              autoFocus={!!price}
              onValueChange={(e) => setUnitPrice(e.value ?? null)}
            />
          </div>
          <div className="col-12 sm:col-4 flex flex-column gap-2">
            <label htmlFor="price-unit">Per</label>
            <Dropdown inputId="price-unit" value={unit} options={UNIT_OPTIONS} onChange={(e) => setUnit(e.value)} />
          </div>
        </div>
        <small className="text-color-secondary line-height-3">
          {price?.source === "CONSUMPTION"
            ? "This price was worked out from your daily consumption. Once you edit it, it's kept as you set it and consumption changes won't overwrite it. Your consumption records stay the same."
            : "Prices you add or edit are kept as you set them. Your consumption records stay the same."}
        </small>
      </form>
    </Dialog>
  );
}
