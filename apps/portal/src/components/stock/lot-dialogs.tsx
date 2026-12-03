"use client";

import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { type FormEvent, type ReactNode, useState } from "react";
import { apiRequest } from "@/lib/api";
import { formatLkr, type MarketRole, type StockLot, type StockQuality } from "@/lib/types";
import { AudiencePicker, PRODUCE_HINTS, audienceLabel } from "../market/audience-picker";
import { fromIsoDate, toIsoDate } from "../consumption/period-dates";
import { FormErrors } from "../form-errors";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { QUALITIES, QUALITY_LABELS } from "./stock-utils";

const QUALITY_OPTIONS = QUALITIES.map((q) => ({ label: QUALITY_LABELS[q], value: q }));

function FormDialog({
  header,
  formId,
  busy,
  submitLabel,
  submitIcon,
  danger,
  onClose,
  children,
}: {
  header: string;
  formId: string;
  busy: boolean;
  submitLabel: string;
  submitIcon: string;
  danger?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "36rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={header}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="submit" form={formId} label={submitLabel} icon={submitIcon} loading={busy} severity={danger ? "danger" : undefined} />
        </div>
      }
    >
      {children}
    </Dialog>
  );
}

/** The quality checker's record of a lot: quality and best-before (needed to allocate it), plus storage details. */
export function InspectionDialog({ lot, onClose, onSaved }: { lot: StockLot; onClose: () => void; onSaved: (lot: StockLot) => void }) {
  const [quality, setQuality] = useState<StockQuality | null>(lot.quality);
  const [bestBefore, setBestBefore] = useState<Date | null>(lot.bestBefore ? fromIsoDate(lot.bestBefore) : null);
  const [sellFrom, setSellFrom] = useState<Date | null>(lot.sellFrom ? fromIsoDate(lot.sellFrom) : null);
  const [inspectedBy, setInspectedBy] = useState(lot.inspectedBy ?? "");
  const [storageLocation, setStorageLocation] = useState(lot.storageLocation ?? "");
  const [temperatureC, setTemperatureC] = useState<number | null>(lot.temperatureC);
  const [moisturePct, setMoisturePct] = useState<number | null>(lot.moisturePct);
  const [notes, setNotes] = useState(lot.notes ?? "");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "inspection-form";
  const stockedAt = fromIsoDate(lot.stockedAt);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!quality) problems.push("Choose the quality.");
    if (!bestBefore) problems.push("Choose the best-before date.");
    else if (toIsoDate(bestBefore) < lot.stockedAt) problems.push("Best-before can't be before the day it was stocked.");
    if (sellFrom && bestBefore && (toIsoDate(sellFrom) < lot.stockedAt || toIsoDate(sellFrom) > toIsoDate(bestBefore))) {
      problems.push("The extra-from day must be between the day it was stocked and best-before.");
    }
    if (problems.length) return setErrors(problems);
    setBusy(true);
    const result = await apiRequest<StockLot>("PATCH", `/api/stock/lots/${lot.id}/inspection`, {
      quality,
      bestBefore: toIsoDate(bestBefore!),
      sellFrom: sellFrom ? toIsoDate(sellFrom) : null,
      inspectedBy: inspectedBy.trim() || null,
      storageLocation: storageLocation.trim() || null,
      temperatureC,
      moisturePct,
      notes: notes.trim() || null,
    });
    setBusy(false);
    if (result.ok) onSaved(result.data);
    else setErrors(result.errors);
  }

  return (
    <FormDialog header={`Quality check · ${lot.code}`} formId={formId} busy={busy} submitLabel="Save check" submitIcon="pi pi-check" onClose={onClose}>
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <p className="m-0 text-color-secondary line-height-3">
          {formatQty(lot.quantity)} {lot.unit} of {lot.product} from {lot.supplierName}, stocked {formatDue(lot.stockedAt, true)}. Once
          quality and best-before are recorded, the lot can be allocated until its best-before day.
        </p>
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="lot-quality">Quality when stocked</label>
            <Dropdown inputId="lot-quality" value={quality} options={QUALITY_OPTIONS} placeholder="Choose" onChange={(e) => setQuality(e.value as StockQuality)} />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="lot-best-before">Best before</label>
            <Calendar
              inputId="lot-best-before"
              value={bestBefore}
              minDate={stockedAt}
              onChange={(e) => setBestBefore((e.value as Date | null) ?? null)}
              dateFormat="dd M yy"
              showIcon
              readOnlyInput
            />
            <small className="text-color-secondary">Last day it should stay in good quality.</small>
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="lot-sell-from">Extra from (optional)</label>
            <Calendar
              inputId="lot-sell-from"
              value={sellFrom}
              minDate={stockedAt}
              maxDate={bestBefore ?? undefined}
              onChange={(e) => setSellFrom((e.value as Date | null) ?? null)}
              dateFormat="dd M yy"
              showIcon
              showButtonBar
              readOnlyInput
            />
            <small className="text-color-secondary">From this day it counts as extra stock you can sell on the market.</small>
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="lot-inspector">Checked by (optional)</label>
            <InputText id="lot-inspector" value={inspectedBy} maxLength={100} onChange={(e) => setInspectedBy(e.target.value)} />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="lot-location">Storage location (optional)</label>
            <InputText id="lot-location" value={storageLocation} maxLength={100} placeholder="e.g. Cold room 2" onChange={(e) => setStorageLocation(e.target.value)} />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="lot-temp">Temperature °C (optional)</label>
            <InputNumber inputId="lot-temp" value={temperatureC} mode="decimal" maxFractionDigits={1} min={-50} max={100} onValueChange={(e) => setTemperatureC(e.value ?? null)} />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="lot-moisture">Moisture % (optional)</label>
            <InputNumber inputId="lot-moisture" value={moisturePct} mode="decimal" maxFractionDigits={1} min={0} max={100} onValueChange={(e) => setMoisturePct(e.value ?? null)} />
          </div>
          <div className="col-12 flex flex-column gap-2">
            <label htmlFor="lot-notes">Notes (optional)</label>
            <InputTextarea id="lot-notes" value={notes} rows={3} maxLength={1000} autoResize onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
      </form>
    </FormDialog>
  );
}

/** Move all or part of a lot to waste by hand (e.g. spoiled or damaged). It's recorded under the Waste tab. */
export function DiscardDialog({ lot, onClose, onSaved }: { lot: StockLot; onClose: () => void; onSaved: (lot: StockLot) => void }) {
  const [quantity, setQuantity] = useState<number | null>(lot.remaining);
  const [reason, setReason] = useState(lot.state === "EXPIRED" ? "Past best-before" : "");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "discard-form";

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!quantity || quantity <= 0) problems.push("Enter how much to move to waste.");
    else if (quantity > lot.remaining) problems.push(`Only ${formatQty(lot.remaining)} ${lot.unit} is left.`);
    if (!reason.trim()) problems.push("Say why it goes to waste.");
    if (problems.length) return setErrors(problems);
    setBusy(true);
    const result = await apiRequest<StockLot>("POST", `/api/stock/lots/${lot.id}/discard`, { quantity, reason: reason.trim() });
    setBusy(false);
    if (result.ok) onSaved(result.data);
    else setErrors(result.errors);
  }

  return (
    <FormDialog
      header={`Move to waste · ${lot.code}`}
      formId={formId}
      busy={busy}
      submitLabel={quantity ? `Move ${formatQty(quantity)} ${lot.unit} to waste` : "Move to waste"}
      submitIcon="pi pi-trash"
      danger
      onClose={onClose}
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <p className="m-0 text-color-secondary line-height-3">
          {lot.product} from {lot.supplierName}, {formatQty(lot.remaining)} {lot.unit} left. Move all of it or just part (e.g. what&apos;s
          spoiled). It&apos;s taken out of the lot and recorded under the Waste tab.
        </p>
        <div className="grid">
          <div className="col-12 sm:col-5 flex flex-column gap-2">
            <label htmlFor="discard-qty">Quantity ({lot.unit})</label>
            <InputNumber inputId="discard-qty" value={quantity} mode="decimal" maxFractionDigits={3} min={0} max={lot.remaining} onValueChange={(e) => setQuantity(e.value ?? null)} />
            <span className="flex align-items-center gap-2">
              <small className="text-color-secondary">
                {formatQty(lot.remaining)} {lot.unit} left
              </small>
              {quantity !== lot.remaining && (
                <Button type="button" label="All" size="small" text className="p-0 text-sm" onClick={() => setQuantity(lot.remaining)} />
              )}
            </span>
          </div>
          <div className="col-12 sm:col-7 flex flex-column gap-2">
            <label htmlFor="discard-reason">Reason</label>
            <InputText id="discard-reason" value={reason} maxLength={200} placeholder="e.g. Spoiled, damaged, pests" onChange={(e) => setReason(e.target.value)} />
          </div>
        </div>
      </form>
    </FormDialog>
  );
}

/**
 * Post stock from a lot to the market. The quantity is set aside from the lot right away; it's on sale from today
 * until best-before, and what doesn't sell can be taken back from the Extra tab.
 */
export function SellLotDialog({ lot, onClose, onSaved }: { lot: StockLot; onClose: () => void; onSaved: (lot: StockLot) => void }) {
  const [quantity, setQuantity] = useState<number | null>(lot.remaining);
  const [unitPrice, setUnitPrice] = useState<number | null>(null);
  const [visibleTo, setVisibleTo] = useState<MarketRole[]>(["BUYER", "SELLER"]);
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "sell-lot-form";
  const total = quantity && unitPrice !== null ? Math.round(quantity * unitPrice * 100) / 100 : null;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!quantity || quantity <= 0) problems.push("Enter how much to sell.");
    else if (quantity > lot.remaining) problems.push(`Only ${formatQty(lot.remaining)} ${lot.unit} is left.`);
    if (unitPrice === null) problems.push("Enter your unit price.");
    if (!visibleTo.length) problems.push("Choose who can see it on the market.");
    if (problems.length) return setErrors(problems);
    setBusy(true);
    const result = await apiRequest<StockLot>("POST", `/api/stock/lots/${lot.id}/market`, {
      quantity,
      unitPrice,
      visibleTo,
      notes: notes.trim() || undefined,
    });
    setBusy(false);
    if (result.ok) onSaved(result.data);
    else setErrors(result.errors);
  }

  return (
    <FormDialog header={`Sell on market · ${lot.code}`} formId={formId} busy={busy} submitLabel="Post to market" submitIcon="pi pi-megaphone" onClose={onClose}>
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <p className="m-0 text-color-secondary line-height-3">
          {lot.product} from {lot.supplierName}, {formatQty(lot.remaining)} {lot.unit} left. It&apos;s on sale from today until best-before (
          {lot.bestBefore ? formatDue(lot.bestBefore, true) : "—"}). The quantity is set aside from this lot now; manage the post and take back what
          doesn&apos;t sell under On market.
        </p>
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="sell-qty">Quantity ({lot.unit})</label>
            <InputNumber inputId="sell-qty" value={quantity} mode="decimal" maxFractionDigits={3} min={0} max={lot.remaining} onValueChange={(e) => setQuantity(e.value ?? null)} />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="sell-price">Price (Rs. per {lot.unit})</label>
            <InputNumber inputId="sell-price" value={unitPrice} mode="decimal" minFractionDigits={2} maxFractionDigits={2} min={0} placeholder="0.00" onValueChange={(e) => setUnitPrice(e.value ?? null)} />
            <small className="text-color-secondary">{total !== null ? `All of it: ${formatLkr(total)}` : " "}</small>
          </div>
          <div className="col-12 flex flex-column gap-2">
            <label htmlFor="sell-notes">Notes (optional)</label>
            <InputTextarea id="sell-notes" value={notes} rows={2} maxLength={1000} autoResize onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
        <AudiencePicker value={visibleTo} onChange={setVisibleTo} hints={PRODUCE_HINTS} />
        {visibleTo.length > 0 && (
          <small className="text-color-secondary">All {audienceLabel(visibleTo)} on AgriSync will see it and can request part of it.</small>
        )}
      </form>
    </FormDialog>
  );
}

/** Move everything left in a lot to waste (e.g. past best-before). */
export function WasteDialog({ lot, onClose, onSaved }: { lot: StockLot; onClose: () => void; onSaved: (lot: StockLot) => void }) {
  const [reason, setReason] = useState(lot.state === "EXPIRED" ? "Past best-before" : "");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "waste-form";

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const result = await apiRequest<StockLot>("POST", `/api/stock/lots/${lot.id}/waste`, { reason: reason.trim() || undefined });
    setBusy(false);
    if (result.ok) onSaved(result.data);
    else setErrors(result.errors);
  }

  return (
    <FormDialog header={`Move to waste · ${lot.code}`} formId={formId} busy={busy} submitLabel={`Move ${formatQty(lot.remaining)} ${lot.unit} to waste`} submitIcon="pi pi-trash" danger onClose={onClose}>
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <p className="m-0 line-height-3">
          All {formatQty(lot.remaining)} {lot.unit} of {lot.product} left in this lot goes to waste
          {lot.bestBefore ? ` (best-before was ${formatDue(lot.bestBefore, true)})` : ""}. It&apos;s recorded under the Waste tab.
        </p>
        <div className="flex flex-column gap-2">
          <label htmlFor="waste-reason">Reason</label>
          <InputText id="waste-reason" value={reason} maxLength={200} placeholder="e.g. Past best-before, spoiled" onChange={(e) => setReason(e.target.value)} />
        </div>
      </form>
    </FormDialog>
  );
}
