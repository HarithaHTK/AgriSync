"use client";

import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { InputTextarea } from "primereact/inputtextarea";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import { formatLkr, type Product, type SellerOrder, type Trader } from "@/lib/types";
import { toIsoDate } from "../consumption/period-dates";
import { FormErrors } from "../form-errors";
import { ProductInput, TraderSelect, UNIT_OPTIONS } from "../trade-requests/trade-fields";

/**
 * An off-market order: something you agreed to deliver to one of your traders outside the market. It then works like any
 * order: fill it from your stock, supplier pieces or the suppliers' market, and mark it delivered.
 */
export function ManualOrderDialog({
  traders,
  products,
  onClose,
  onSaved,
}: {
  traders: Trader[];
  products: Product[];
  onClose: () => void;
  onSaved: (o: SellerOrder) => void;
}) {
  const [traderId, setTraderId] = useState<string | null>(null);
  const [product, setProduct] = useState("");
  const [unit, setUnit] = useState<string>("kg");
  const [quantity, setQuantity] = useState<number | null>(null);
  const [unitPrice, setUnitPrice] = useState<number | null>(null);
  const [date, setDate] = useState<Date | null>(null);
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "manual-order-form";

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const missing = [
      !traderId && "Choose who the order is for.",
      !product.trim() && "Enter the product.",
      !quantity && "Enter the quantity.",
      unitPrice === null && "Enter the unit price they'll pay.",
      !date && "Choose the delivery day.",
    ].filter(Boolean) as string[];
    if (missing.length) return setErrors(missing);
    setBusy(true);
    setErrors([]);
    const result = await apiRequest<SellerOrder>("POST", "/api/orders", {
      traderId,
      product: product.trim(),
      unit,
      quantity,
      unitPrice,
      date: toIsoDate(date!),
      notes: notes.trim() || undefined,
    });
    setBusy(false);
    return result.ok ? onSaved(result.data) : setErrors(result.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "38rem" }}
      breakpoints={{ "640px": "95vw" }}
      header="New off-market order"
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="submit" form={formId} label={busy ? "Saving…" : "Add order"} icon="pi pi-check" loading={busy} />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <small className="text-color-secondary line-height-3">
          For an order you agreed outside the market. Fill it like any order: from your stock, suppliers you add, or the suppliers&apos;
          market.
        </small>
        <div className="flex flex-column gap-2">
          <label htmlFor="mo-trader">For</label>
          <TraderSelect id="mo-trader" traders={traders} value={traderId} onChange={setTraderId} />
        </div>
        <div className="grid">
          <div className="col-12 sm:col-8 flex flex-column gap-2">
            <label htmlFor="mo-product">Product</label>
            <ProductInput id="mo-product" products={products} value={product} onChange={setProduct} onUnit={setUnit} />
          </div>
          <div className="col-12 sm:col-4 flex flex-column gap-2">
            <label htmlFor="mo-unit">Unit</label>
            <Dropdown inputId="mo-unit" value={unit} options={UNIT_OPTIONS} onChange={(e) => setUnit(e.value as string)} />
          </div>
        </div>
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="mo-qty">Quantity ({unit})</label>
            <InputNumber inputId="mo-qty" value={quantity} onValueChange={(e) => setQuantity(e.value ?? null)} min={0} maxFractionDigits={3} />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="mo-price">Unit price (LKR / {unit})</label>
            <InputNumber inputId="mo-price" value={unitPrice} onValueChange={(e) => setUnitPrice(e.value ?? null)} min={0} maxFractionDigits={2} />
          </div>
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="mo-date">Delivery day</label>
          <Calendar inputId="mo-date" value={date} onChange={(e) => setDate((e.value as Date) ?? null)} dateFormat="d M yy" showIcon />
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="mo-notes">Notes (optional)</label>
          <InputTextarea id="mo-notes" value={notes} rows={2} maxLength={500} autoResize onChange={(e) => setNotes(e.target.value)} />
        </div>
        {quantity && unitPrice !== null ? (
          <small className="text-color-secondary">Order value: {formatLkr(Math.round(quantity * unitPrice * 100) / 100)}</small>
        ) : null}
      </form>
    </Dialog>
  );
}
