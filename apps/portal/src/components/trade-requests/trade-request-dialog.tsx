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
import type { Demand, Product, SellerOrder, Trader, TradeDirection, TradeRequest } from "@/lib/types";
import { fromIsoDate, toIsoDate } from "../consumption/period-dates";
import { FormErrors } from "../form-errors";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { ProductInput, TraderSelect, UNIT_OPTIONS } from "./trade-fields";

type Purpose = "ORDER" | "DEMAND" | "STOCK";
const PURPOSES: { label: string; value: Purpose }[] = [
  { label: "For an order", value: "ORDER" },
  { label: "For a stock demand", value: "DEMAND" },
  { label: "For my stock", value: "STOCK" },
];

/** A stock demand (or one of its portions) that still needs supply, as a choice. */
export function demandChoices(demands: Demand[], unit?: string) {
  const out: { label: string; value: string; demandId: string; portionId: string | null; needed: number; unit: string; product: string }[] = [];
  for (const d of demands) {
    if (unit && d.unit !== unit) continue;
    const head = `${d.product} · ${d.period.toLowerCase()} from ${formatDue(d.periodStart)}`;
    if (d.fulfillment === "PORTIONS") {
      for (const p of d.portions) {
        const needed = Math.max(0, p.quantity - p.committed);
        if (needed > 0) out.push({ label: `${head} · portion due ${formatDue(p.dueDate)} · ${formatQty(needed)} ${d.unit} needed`, value: `${d.id}:${p.id}`, demandId: d.id, portionId: p.id, needed, unit: d.unit, product: d.product });
      }
    } else {
      const needed = Math.max(0, d.quantity - d.committed);
      if (needed > 0) out.push({ label: `${head} · ${formatQty(needed)} ${d.unit} needed`, value: d.id, demandId: d.id, portionId: null, needed, unit: d.unit, product: d.product });
    }
  }
  return out;
}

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
  demands = [],
  preset,
  buyer = false,
  onClose,
  onSaved,
}: {
  direction: TradeDirection;
  request?: TradeRequest;
  traders: Trader[];
  products: Product[];
  /** Your orders; open ones can be picked for a BUY request. */
  orders: SellerOrder[];
  /** Your stock demands; ones still needing supply can be picked for a BUY request. */
  demands?: Demand[];
  /** A new BUY request for this order or demand (from Supply & demand). */
  preset?: { orderId: string } | { demandId: string; portionId?: string | null };
  /** Buyers buy only for their demands (it becomes a supply on the demand), so there's no purpose to pick. */
  buyer?: boolean;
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
  const [purpose, setPurpose] = useState<Purpose>(
    request
      ? request.forStock
        ? "STOCK"
        : request.demandId
          ? "DEMAND"
          : "ORDER"
      : preset
        ? "orderId" in preset
          ? "ORDER"
          : "DEMAND"
        : buyer
          ? "DEMAND"
          : "STOCK",
  );
  const [orderId, setOrderId] = useState<string | null>(request?.targetOrderId ?? (preset && "orderId" in preset ? preset.orderId : null));
  const [demandKey, setDemandKey] = useState<string | null>(() => {
    const d = request?.demandId ? { demandId: request.demandId, portionId: request.portionId } : preset && "demandId" in preset ? preset : null;
    return d ? (d.portionId ? `${d.demandId}:${d.portionId}` : d.demandId) : null;
  });
  const demandOptions = demandChoices(demands);
  // Keep the request's own demand listed even when it's already fully committed.
  const demandChoice = demandOptions.find((o) => o.value === demandKey);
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

  function pickDemand(key: string) {
    setDemandKey(key);
    const o = demandOptions.find((x) => x.value === key);
    if (o) {
      if (!product) setProduct(o.product);
      setUnit(o.unit);
      if (!quantity) setQuantity(o.needed);
    }
  }

  // Preset target from Supply & demand: fill product, unit and quantity once.
  const [presetApplied, setPresetApplied] = useState(false);
  if (!request && preset && !presetApplied) {
    setPresetApplied(true);
    if ("orderId" in preset) pickOrder(preset.orderId);
    else if (demandKey) pickDemand(demandKey);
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
      !sell && purpose === "DEMAND" && !demandKey && (buyer ? "Choose the demand it's for." : "Choose the stock demand it's for."),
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
      ...(sell
        ? {}
        : purpose === "STOCK"
          ? { forStock: true }
          : purpose === "ORDER"
            ? { forStock: false, targetOrderId: orderId }
            : (() => {
                const [demandId, portionId] = demandKey!.split(":");
                return { forStock: false, demandId, ...(portionId ? { portionId } : {}) };
              })()),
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
            : buyer
              ? "A request for stock from one of your traders outside the market, for one of your demands. When they agree, mark it accepted: it becomes a supply on that demand (Supply & demand), and goes into your stock once it's supplied."
              : "A request for stock from one of your traders outside the market. When they agree, mark it accepted: it becomes a supplier piece of your order, a supply on your stock demand, or waits under My stocks → Incoming."}
        </small>
        <div className="flex flex-column gap-2">
          <label htmlFor="tr-trader">{sell ? "Buyer" : "Supplier"}</label>
          <TraderSelect id="tr-trader" traders={traders} value={traderId} onChange={setTraderId} />
        </div>
        {!sell && (
          <div className="flex flex-column gap-2">
            <span id="tr-purpose-label">{buyer ? "Which demand it's for" : "What it's for"}</span>
            {!buyer && (
            <SelectButton
              value={purpose}
              options={PURPOSES}
              optionLabel="label"
              optionValue="value"
              allowEmpty={false}
              onChange={(e) => setPurpose(e.value as Purpose)}
              aria-labelledby="tr-purpose-label"
            />
            )}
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
            {purpose === "DEMAND" && (
              <Dropdown
                inputId="tr-demand"
                value={demandKey}
                options={demandChoice || !demandKey ? demandOptions : [...demandOptions, { label: request?.demandLabel ?? "Current demand", value: demandKey }]}
                onChange={(e) => pickDemand(e.value as string)}
                placeholder={buyer ? "Choose a demand" : "Choose a stock demand"}
                emptyMessage={buyer ? "No demands still needing supply. Add one under Supply & demand." : "No stock demands still needing supply. Add one under Supply & demand."}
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
            <Dropdown inputId="tr-unit" value={unit} options={UNIT_OPTIONS} onChange={(e) => setUnit(e.value as string)} disabled={!sell && ((purpose === "ORDER" && !!orderId) || (purpose === "DEMAND" && !!demandKey))} />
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
