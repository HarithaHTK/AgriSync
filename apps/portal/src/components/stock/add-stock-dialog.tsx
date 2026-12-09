"use client";

import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Checkbox } from "primereact/checkbox";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { SelectButton } from "primereact/selectbutton";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { Demand, Product, StockLot, StockQuality, Trader } from "@/lib/types";
import { formatPeriod, toIsoDate } from "../consumption/period-dates";
import { FormErrors } from "../form-errors";
import { SupplierNameField } from "../traders/supplier-name-field";
import { formatQty, remainingOf } from "../supply-demand/demand-utils";
import { QUALITIES, QUALITY_LABELS } from "./stock-utils";

export type AddStockBucket = "IN_STOCK" | "EXTRA" | "INCOMING" | "WASTE";
const BUCKETS: { label: string; value: AddStockBucket; icon: string }[] = [
  { label: "In stock", value: "IN_STOCK", icon: "pi pi-box" },
  { label: "Extra", value: "EXTRA", icon: "pi pi-star" },
  { label: "Incoming", value: "INCOMING", icon: "pi pi-truck" },
  { label: "Waste", value: "WASTE", icon: "pi pi-trash" },
];
const HINTS: Record<AddStockBucket, string> = {
  IN_STOCK: "A new lot in stock. Record the quality check now, or later from the In stock tab, before it can be allocated or sold.",
  EXTRA: "A checked lot that counts as extra from the day it's stocked, ready to sell on the market.",
  INCOMING: "Stock still on its way is a supply on one of your demands: it shows under Incoming and as a Manual buying request, and becomes a lot when you mark it Supplied.",

  WASTE: "Stock that's already unusable: it's recorded straight under Waste.",
};
const QUALITY_OPTIONS = QUALITIES.map((q) => ({ label: QUALITY_LABELS[q], value: q }));

/**
 * Add stock by hand on My stocks, into In stock, Extra or Waste (a lot that then works like any other), or Incoming
 * (pick a demand, then the usual Add supply form takes over). In stock and Extra can go straight on to the market.
 */
export function AddStockDialog({
  products,
  demands = [],
  buckets = ["IN_STOCK", "EXTRA", "INCOMING", "WASTE"],
  incoming = "demand",
  onIncomingRequest,
  traders = [],
  supplierNames = [],
  onClose,
  onSaved,
  onIncoming,
}: {
  products: Product[];
  demands?: Demand[];
  /** Which buckets to offer (sellers and suppliers have no Extra tab). */
  buckets?: AddStockBucket[];
  /** What Incoming means: a supply on a demand (buyers), or a buying request for stock (sellers and suppliers). */
  incoming?: "demand" | "request";
  /** Incoming as a request: continue with the buying request form. */
  onIncomingRequest?: () => void;
  /** Your traders, listed first for who it came from (as in Add supply). */
  traders?: Trader[];
  /** Suppliers named on your lots before, suggested after your traders. */
  supplierNames?: string[];
  onClose: () => void;
  /** The new lot, its bucket, and whether to open "Sell on the market" for it. */
  onSaved: (lot: StockLot, bucket: Exclude<AddStockBucket, "INCOMING">, sell: boolean) => void;
  /** Incoming as a supply: continue with Add supply on this demand. */
  onIncoming?: (demand: Demand) => void;
}) {
  const [bucket, setBucket] = useState<AddStockBucket>("IN_STOCK");
  const [productId, setProductId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState<number | null>(null);
  const [supplierName, setSupplierName] = useState("");
  const [stockedAt, setStockedAt] = useState<Date | null>(new Date());
  const [notes, setNotes] = useState("");
  const [checkNow, setCheckNow] = useState(false);
  const [quality, setQuality] = useState<StockQuality | null>(null);
  const [bestBefore, setBestBefore] = useState<Date | null>(null);
  const [sellFrom, setSellFrom] = useState<Date | null>(null);
  const [storageLocation, setStorageLocation] = useState("");
  const [sell, setSell] = useState(false);
  const [wasteReason, setWasteReason] = useState("");
  const [demandId, setDemandId] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "add-stock-form";

  const product = products.find((p) => p.id === productId) ?? null;
  const withCheck = bucket === "EXTRA" || (bucket === "IN_STOCK" && checkNow);
  const canSell = withCheck && !!quality && !!bestBefore;
  const openDemands = demands
    .filter((d) => remainingOf(d.quantity, d.committed) > 0 && (!productId || d.productId === productId))
    .sort((a, b) => a.periodStart.localeCompare(b.periodStart));
  const demandOptions = openDemands.map((d) => ({
    label: `${d.product} · ${formatPeriod(d)} · ${formatQty(remainingOf(d.quantity, d.committed))} ${d.unit} not arranged`,
    value: d.id,
  }));
  const productOptions = products.map((p) => ({ label: `${p.name} (${p.unit})`, value: p.id }));

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (bucket === "INCOMING") {
      if (incoming === "request") return onIncomingRequest?.();
      const d = demands.find((x) => x.id === demandId);
      return d ? onIncoming?.(d) : setErrors(["Choose the demand it's coming for."]);
    }
    const problems: string[] = [];
    if (!product) problems.push("Choose the product.");
    if (!quantity || quantity <= 0) problems.push("Enter how much you're adding.");
    if (!stockedAt) problems.push("Choose the day it came into stock.");
    if (withCheck) {
      if (!quality) problems.push("Choose the quality.");
      if (!bestBefore) problems.push("Choose the best-before date.");
      else if (stockedAt && toIsoDate(bestBefore) < toIsoDate(stockedAt)) problems.push("Best-before can't be before the day it was stocked.");
    }
    if (problems.length) return setErrors(problems);

    setBusy(true);
    setErrors([]);
    const result = await apiRequest<StockLot>("POST", "/api/stock/lots", {
      bucket,
      productId,
      quantity,
      stockedAt: toIsoDate(stockedAt!),
      ...(supplierName.trim() ? { supplierName: supplierName.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(withCheck
        ? {
            inspection: {
              quality,
              bestBefore: toIsoDate(bestBefore!),
              ...(bucket === "IN_STOCK" && sellFrom ? { sellFrom: toIsoDate(sellFrom) } : {}),
              ...(storageLocation.trim() ? { storageLocation: storageLocation.trim() } : {}),
            },
          }
        : {}),
      ...(bucket === "WASTE" && wasteReason.trim() ? { wasteReason: wasteReason.trim() } : {}),
    });
    setBusy(false);
    if (!result.ok) return setErrors(result.errors);
    onSaved(result.data, bucket, canSell && sell);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "38rem" }}
      breakpoints={{ "640px": "95vw" }}
      header="Add stock"
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button
            type="submit"
            form={formId}
            label={bucket === "INCOMING" ? (incoming === "request" ? "Next: add the request" : "Next: add the supply") : busy ? "Saving…" : canSell && sell ? "Add and sell" : "Add stock"}
            icon={bucket === "INCOMING" ? "pi pi-arrow-right" : "pi pi-check"}
            loading={busy}
          />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <div className="flex flex-column gap-2">
          <span>Where does it go?</span>
          <SelectButton
            value={bucket}
            options={BUCKETS.filter((b) => buckets.includes(b.value))}
            optionValue="value"
            allowEmpty={false}
            onChange={(e) => (setBucket(e.value as AddStockBucket), setErrors([]))}
            itemTemplate={(o: (typeof BUCKETS)[number]) => (
              <span className="flex align-items-center gap-2">
                <i className={o.icon} />
                {o.label}
              </span>
            )}
            aria-label="Where the stock goes"
          />
          <small className="text-color-secondary line-height-3">
            {bucket === "INCOMING" && incoming === "request"
              ? "Stock on its way is a purchase for your stock: add the buying request next. It shows in My requests and, once accepted, under Incoming, where you receive it into stock."
              : HINTS[bucket]}
          </small>
        </div>

        {!(bucket === "INCOMING" && incoming === "request") && (
        <div className="flex flex-column gap-2">
          <label htmlFor="add-stock-product">Product</label>
          <Dropdown
            inputId="add-stock-product"
            value={productId}
            options={productOptions}
            filter
            placeholder={products.length ? "Choose one of your products" : "Add products first (Products page)"}
            emptyMessage="No products yet."
            onChange={(e) => (setProductId(e.value as string), setDemandId(null))}
          />
        </div>
        )}

        {bucket === "INCOMING" && incoming === "request" ? null : bucket === "INCOMING" ? (
          <div className="flex flex-column gap-2">
            <label htmlFor="add-stock-demand">For which demand?</label>
            <Dropdown
              inputId="add-stock-demand"
              value={demandId}
              options={demandOptions}
              placeholder={openDemands.length ? "Choose a demand" : "No open demands for this product"}
              emptyMessage="No open demands. Add one on Supply & demand first."
              onChange={(e) => setDemandId(e.value as string)}
            />
            <small className="text-color-secondary">Next you&apos;ll enter the supplier, quantity, day and price, as on Supply &amp; demand.</small>
          </div>
        ) : (
          <>
            <div className="grid">
              <div className="col-12 sm:col-6 flex flex-column gap-2">
                <label htmlFor="add-stock-qty">Quantity{product ? ` (${product.unit})` : ""}</label>
                <InputNumber inputId="add-stock-qty" value={quantity} mode="decimal" maxFractionDigits={3} min={0} placeholder="0" onValueChange={(e) => setQuantity(e.value ?? null)} />
              </div>
              <div className="col-12 sm:col-6 flex flex-column gap-2">
                <label htmlFor="add-stock-day">Came into stock on</label>
                <Calendar inputId="add-stock-day" value={stockedAt} maxDate={new Date()} onChange={(e) => setStockedAt((e.value as Date | null) ?? null)} dateFormat="dd M yy" showIcon readOnlyInput />
              </div>
              <div className="col-12">
                <SupplierNameField
                  id="add-stock-supplier"
                  label="Supplier (optional)"
                  traders={traders}
                  supplierNames={supplierNames}
                  value={supplierName}
                  onChange={setSupplierName}
                />
              </div>
            </div>

            {bucket === "IN_STOCK" && (
              <div className="flex align-items-center gap-2">
                <Checkbox inputId="add-stock-check" checked={checkNow} onChange={(e) => setCheckNow(!!e.checked)} />
                <label htmlFor="add-stock-check">Record the quality check now</label>
              </div>
            )}

            {withCheck && (
              <div className="grid">
                <div className="col-12 sm:col-6 flex flex-column gap-2">
                  <label htmlFor="add-stock-quality">Quality</label>
                  <Dropdown inputId="add-stock-quality" value={quality} options={QUALITY_OPTIONS} placeholder="Choose" onChange={(e) => setQuality(e.value as StockQuality)} />
                </div>
                <div className="col-12 sm:col-6 flex flex-column gap-2">
                  <label htmlFor="add-stock-best">Best before</label>
                  <Calendar inputId="add-stock-best" value={bestBefore} minDate={stockedAt ?? undefined} onChange={(e) => setBestBefore((e.value as Date | null) ?? null)} dateFormat="dd M yy" showIcon readOnlyInput />
                </div>
                {bucket === "IN_STOCK" && (
                  <div className="col-12 sm:col-6 flex flex-column gap-2">
                    <label htmlFor="add-stock-extra">Extra from (optional)</label>
                    <Calendar
                      inputId="add-stock-extra"
                      value={sellFrom}
                      minDate={stockedAt ?? undefined}
                      maxDate={bestBefore ?? undefined}
                      onChange={(e) => setSellFrom((e.value as Date | null) ?? null)}
                      dateFormat="dd M yy"
                      showIcon
                      showButtonBar
                      readOnlyInput
                    />
                  </div>
                )}
                <div className="col-12 sm:col-6 flex flex-column gap-2">
                  <label htmlFor="add-stock-location">Storage location (optional)</label>
                  <InputText id="add-stock-location" value={storageLocation} maxLength={100} placeholder="e.g. Cold room 2" onChange={(e) => setStorageLocation(e.target.value)} />
                </div>
              </div>
            )}

            {withCheck && (
              <div className="flex flex-column gap-1">
                <span className="flex align-items-center gap-2">
                  <Checkbox inputId="add-stock-sell" checked={sell} disabled={!canSell} onChange={(e) => setSell(!!e.checked)} />
                  <label htmlFor="add-stock-sell">Sell it on the market</label>
                </span>
                <small className="text-color-secondary line-height-3">
                  {canSell ? "After adding, you'll set how much to post, the price and who sees it, like selling any lot." : "Fill in the quality and best-before to sell it."}
                </small>
              </div>
            )}

            {bucket === "WASTE" && (
              <div className="flex flex-column gap-2">
                <label htmlFor="add-stock-reason">Why is it waste? (optional)</label>
                <InputText id="add-stock-reason" value={wasteReason} maxLength={200} placeholder="e.g. Spoiled on arrival" onChange={(e) => setWasteReason(e.target.value)} />
              </div>
            )}

            <div className="flex flex-column gap-2">
              <label htmlFor="add-stock-notes">Notes (optional)</label>
              <InputTextarea id="add-stock-notes" value={notes} rows={2} maxLength={500} autoResize onChange={(e) => setNotes(e.target.value)} />
            </div>
          </>
        )}
      </form>
    </Dialog>
  );
}

