"use client";

import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { InputTextarea } from "primereact/inputtextarea";
import { SelectButton } from "primereact/selectbutton";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { Product, SellerOrder, Trader, TradeDirection, TradeRequest } from "@/lib/types";
import { fromIsoDate, toIsoDate } from "../consumption/period-dates";
import { FormErrors } from "../form-errors";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { ProductInput, TraderSelect, UNIT_OPTIONS } from "./trade-fields";

const PURPOSES = [
  { label: "For one of my orders", value: "ORDER" as const },
  { label: "For my stock", value: "STOCK" as const },
];

/**
 * Add (no `request`) or edit a pending off-market request. SELL: you offer to supply a trader. BUY: you ask a trader for
 * stock, for one of your open orders (same unit) or for your stock.
 */
export function TradeRequestDialog({
  direction,
  request,
  traders,
  products,
  orders,
  onClose,
  onSaved,
}: {
  direction: TradeDirection;
  request?: TradeRequest;
  traders: Trader[];
  products: Product[];
  /** Your orders; open ones can be picked for a BUY request. */
  orders: SellerOrder[];
  onClose: () => void;
  onSaved: (r: TradeRequest) => void;
}) {
  const sell = direction === "SELL";
  const [traderId, setTraderId] = useState<string | null>(request?.trader.id ?? null);
  const [product, setProduct] = useState(request?.product ?? "");
  const [unit, setUnit] = useState<string>(request?.unit ?? "kg");
  const [quantity, setQuantity] = useState<number | null>(request?.quantity ?? null);
  const [unitPrice, setUnitPrice] = useState<number | null>(request?.unitPrice ?? null);
  const [date, setDate] = useState<Date | null>(request ? fromIsoDate(request.date) : null);
  const [notes, setNotes] = useState(request?.notes ?? "");
  const [purpose, setPurpose] = useState<"ORDER" | "STOCK">(request && !request.forStock ? "ORDER" : "STOCK");
  const [orderId, setOrderId] = useState<string | null>(request?.targetOrderId ?? null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "trade-request-form";

  const openOrders = orders
    .filter((o) => (o.status === "IN_PROGRESS" || o.status === "READY") && o.unassigned > 0)
    .map((o) => ({
      label: `${o.product} for ${o.buyerName} · ${formatQty(o.unassigned)} ${o.unit} to assign · deliver ${formatDue(o.date)}`,
      value: o.id,
      order: o,
    }));

  function pickOrder(id: string) {
    setOrderId(id);
    const o = orders.find((x) => x.id === id);
    if (o) {
      if (!product) setProduct(o.product);
      setUnit(o.unit);
      if (!quantity) setQuantity(o.unassigned);
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const missing = [
      !traderId && "Choose a trader.",
      !product.trim() && "Enter the product.",
      !quantity && "Enter the quantity.",
      sell && unitPrice === null && "Enter the unit price they'll pay.",
      !date && "Choose the day.",
      !sell && purpose === "ORDER" && !orderId && "Choose the order it's for.",
    ].filter(Boolean) as string[];
    if (missing.length) return setErrors(missing);
    const body = {
      traderId,
      product: product.trim(),
      unit,
      quantity,
      unitPrice,
      date: toIsoDate(date!),
      notes: notes.trim() || null,
      ...(sell ? {} : purpose === "STOCK" ? { forStock: true } : { forStock: false, targetOrderId: orderId }),
    };
    setBusy(true);
    setErrors([]);
    const result = request
      ? await apiRequest<TradeRequest>("PATCH", `/api/trade-requests/${request.id}`, body)
      : await apiRequest<TradeRequest>("POST", "/api/trade-requests", { direction, ...body });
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
      header={request ? "Edit off-market request" : sell ? "New off-market selling request" : "New off-market buying request"}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="submit" form={formId} label={busy ? "Saving…" : request ? "Save changes" : "Add request"} icon="pi pi-check" loading={busy} />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <small className="text-color-secondary line-height-3">
          {sell
            ? "An offer to supply one of your traders outside the market. When they agree, mark it accepted and it becomes an order."
            : "A request for stock from one of your traders outside the market. When they agree, mark it accepted: it becomes a supplier piece of your order, or waits under My stocks → Incoming."}
        </small>
        <div className="flex flex-column gap-2">
          <label htmlFor="tr-trader">{sell ? "Buyer" : "Supplier"}</label>
          <TraderSelect id="tr-trader" traders={traders} value={traderId} onChange={setTraderId} />
        </div>
        {!sell && (
          <div className="flex flex-column gap-2">
            <span id="tr-purpose-label">What it&apos;s for</span>
            <SelectButton
              value={purpose}
              options={PURPOSES}
              optionLabel="label"
              optionValue="value"
              allowEmpty={false}
              onChange={(e) => setPurpose(e.value as "ORDER" | "STOCK")}
              aria-labelledby="tr-purpose-label"
            />
            {purpose === "ORDER" && (
              <Dropdown
                inputId="tr-order"
                value={orderId}
                options={openOrders}
                onChange={(e) => pickOrder(e.value as string)}
                placeholder="Choose an open order"
                emptyMessage="No open orders with something left to assign."
                filter
              />
            )}
          </div>
        )}
        <div className="grid">
          <div className="col-12 sm:col-8 flex flex-column gap-2">
            <label htmlFor="tr-product">Product</label>
            <ProductInput id="tr-product" products={products} value={product} onChange={setProduct} onUnit={setUnit} />
          </div>
          <div className="col-12 sm:col-4 flex flex-column gap-2">
            <label htmlFor="tr-unit">Unit</label>
            <Dropdown inputId="tr-unit" value={unit} options={UNIT_OPTIONS} onChange={(e) => setUnit(e.value as string)} disabled={!sell && purpose === "ORDER" && !!orderId} />
          </div>
        </div>
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="tr-qty">Quantity ({unit})</label>
            <InputNumber inputId="tr-qty" value={quantity} onValueChange={(e) => setQuantity(e.value ?? null)} min={0} maxFractionDigits={3} />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="tr-price">{sell ? `Unit price they pay (LKR / ${unit})` : `Unit price you pay (LKR / ${unit}, optional)`}</label>
            <InputNumber inputId="tr-price" value={unitPrice} onValueChange={(e) => setUnitPrice(e.value ?? null)} min={0} maxFractionDigits={2} />
          </div>
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="tr-date">{sell ? "Delivery day" : "Day you'll receive it"}</label>
          <Calendar inputId="tr-date" value={date} onChange={(e) => setDate((e.value as Date) ?? null)} dateFormat="d M yy" showIcon />
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="tr-notes">Notes (optional)</label>
          <InputTextarea id="tr-notes" value={notes} rows={2} maxLength={500} autoResize onChange={(e) => setNotes(e.target.value)} />
        </div>
      </form>
    </Dialog>
  );
}
