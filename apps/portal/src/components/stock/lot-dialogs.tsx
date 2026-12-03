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
import type { StockLot, StockQuality } from "@/lib/types";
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
    if (problems.length) return setErrors(problems);
    setBusy(true);
    const result = await apiRequest<StockLot>("PATCH", `/api/stock/lots/${lot.id}/inspection`, {
      quality,
      bestBefore: toIsoDate(bestBefore!),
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

/** Throw away (part of) a lot, e.g. spoiled or past best-before. Counts as waste in the history. */
export function DiscardDialog({ lot, onClose, onSaved }: { lot: StockLot; onClose: () => void; onSaved: (lot: StockLot) => void }) {
  const [quantity, setQuantity] = useState<number | null>(lot.remaining);
  const [reason, setReason] = useState(lot.state === "EXPIRED" ? "Past best-before" : "");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "discard-form";

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!quantity || quantity <= 0) problems.push("Enter how much to discard.");
    else if (quantity > lot.remaining) problems.push(`Only ${formatQty(lot.remaining)} ${lot.unit} is left.`);
    if (!reason.trim()) problems.push("Say why it's discarded.");
    if (problems.length) return setErrors(problems);
    setBusy(true);
    const result = await apiRequest<StockLot>("POST", `/api/stock/lots/${lot.id}/discard`, { quantity, reason: reason.trim() });
    setBusy(false);
    if (result.ok) onSaved(result.data);
    else setErrors(result.errors);
  }

  return (
    <FormDialog header={`Discard stock · ${lot.code}`} formId={formId} busy={busy} submitLabel="Discard" submitIcon="pi pi-trash" danger onClose={onClose}>
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <div className="grid">
          <div className="col-12 sm:col-5 flex flex-column gap-2">
            <label htmlFor="discard-qty">Quantity ({lot.unit})</label>
            <InputNumber inputId="discard-qty" value={quantity} mode="decimal" maxFractionDigits={3} min={0} max={lot.remaining} onValueChange={(e) => setQuantity(e.value ?? null)} />
            <small className="text-color-secondary">
              {formatQty(lot.remaining)} {lot.unit} left
            </small>
          </div>
          <div className="col-12 sm:col-7 flex flex-column gap-2">
            <label htmlFor="discard-reason">Reason</label>
            <InputText id="discard-reason" value={reason} maxLength={200} placeholder="e.g. Spoiled" onChange={(e) => setReason(e.target.value)} />
          </div>
        </div>
      </form>
    </FormDialog>
  );
}
