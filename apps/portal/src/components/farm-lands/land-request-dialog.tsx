"use client";

import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { InputTextarea } from "primereact/inputtextarea";
import { type FormEvent, useMemo, useState } from "react";
import { apiRequest } from "@/lib/api";
import { CONSUMPTION_UNITS, type Demand, type FarmLand, formatLkr, type LandRequest } from "@/lib/types";
import { fromIsoDate, toIsoDate } from "../consumption/period-dates";
import { FormErrors } from "../form-errors";
import { demandTargets } from "../offers/offer-request-dialog";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { formatArea } from "./land-utils";

const UNIT_OPTIONS = CONSUMPTION_UNITS.map((u) => ({ label: u, value: u }));

/**
 * Ask a farmer to grow a crop on their land: a buyer for one of their demands, a seller or supplier for their stock. If
 * the farmer accepts, it's an accepted pre-harvest deal (under My requests) filled from the harvest.
 */
export function LandRequestDialog({
  land,
  viewer,
  demands = [],
  onClose,
  onSent,
}: {
  land: FarmLand;
  viewer: "BUYER" | "SELLER" | "SUPPLIER";
  demands?: Demand[];
  onClose: () => void;
  onSent: (r: LandRequest) => void;
}) {
  const isBuyer = viewer === "BUYER";
  const [product, setProduct] = useState(land.suitableCrops[0] ?? "");
  const [unit, setUnit] = useState("kg");
  const targets = useMemo(() => (isBuyer ? demandTargets(demands, unit) : []), [isBuyer, demands, unit]);
  const [key, setKey] = useState<string | null>(null);
  const target = targets.find((t) => t.key === key) ?? null;
  const [quantity, setQuantity] = useState<number | null>(null);
  const [unitPrice, setUnitPrice] = useState<number | null>(null);
  const [neededBy, setNeededBy] = useState<Date | null>(null);
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "land-request-form";
  const minDate = fromIsoDate(land.availableFrom > toIsoDate(new Date()) ? land.availableFrom : toIsoDate(new Date()));
  const cropOptions = [...new Set([...land.suitableCrops, ...(product && !land.suitableCrops.includes(product) ? [product] : [])])];

  function pickTarget(k: string | null) {
    setKey(k);
    const t = targets.find((x) => x.key === k);
    if (t) {
      setQuantity(t.needed);
      if (t.due >= land.availableFrom) setNeededBy(fromIsoDate(t.due));
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!product.trim()) problems.push("Choose or type the crop you want.");
    if (isBuyer && !target) problems.push("Choose which of your demands this is for.");
    if (!quantity || quantity <= 0) problems.push("Enter how much you want.");
    else if (target && quantity > target.needed) problems.push(`That demand still needs ${formatQty(target.needed)} ${unit}; ask for that much or less.`);
    if (unitPrice === null) problems.push("Enter the price you offer.");
    if (!neededBy) problems.push("Choose when you need the harvest.");
    if (problems.length) return setErrors(problems);

    setBusy(true);
    setErrors([]);
    const result = await apiRequest<LandRequest>("POST", "/api/land-requests", {
      landId: land.id,
      product: product.trim(),
      unit,
      quantity,
      unitPrice,
      neededBy: toIsoDate(neededBy!),
      ...(target ? target.body : {}),
      notes: notes.trim() || undefined,
    });
    setBusy(false);
    if (result.ok) onSent(result.data);
    else setErrors(result.errors);
  }

  const total = quantity && unitPrice !== null ? Math.round(quantity * unitPrice * 100) / 100 : null;

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "38rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={
        <span className="flex flex-column gap-1">
          <span>Request a crop · {land.name}</span>
          <small className="text-color-secondary font-normal">
            {formatArea(land)} in {land.location} · {land.postedBy.firstName} {land.postedBy.lastName}
          </small>
        </span>
      }
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="submit" form={formId} label={busy ? "Sending…" : "Send request"} icon="pi pi-send" loading={busy} />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <p className="m-0 text-color-secondary line-height-3">
          Tell the farmer what to grow for you. If they accept, they plan the crop on this land and you have an accepted deal for the harvest
          {isBuyer ? ", added to your supplies for that demand" : ", received into your stock when it's harvested"}. You can follow it under My
          requests.
        </p>
        <div className="grid">
          <div className="col-12 sm:col-8 flex flex-column gap-2">
            <label htmlFor="land-request-crop">Crop</label>
            <Dropdown
              inputId="land-request-crop"
              value={product}
              options={cropOptions.map((c) => ({ label: c, value: c }))}
              editable
              placeholder="Choose or type a crop"
              onChange={(e) => setProduct(String(e.value ?? ""))}
            />
            <small className="text-color-secondary">{land.suitableCrops.length ? "The farmer suggests these; you can type another." : " "}</small>
          </div>
          <div className="col-12 sm:col-4 flex flex-column gap-2">
            <label htmlFor="land-request-unit">Unit</label>
            <Dropdown
              inputId="land-request-unit"
              value={unit}
              options={UNIT_OPTIONS}
              onChange={(e) => {
                setUnit(e.value as string);
                setKey(null);
              }}
            />
          </div>
        </div>

        {isBuyer &&
          (targets.length ? (
            <div className="flex flex-column gap-2">
              <label htmlFor="land-request-target">For which demand?</label>
              <Dropdown
                inputId="land-request-target"
                value={key}
                placeholder="Choose a demand"
                options={targets.map((t) => ({ label: `${t.label} · ${formatQty(t.needed)} ${unit} needed`, value: t.key }))}
                onChange={(e) => pickTarget((e.value as string | null) ?? null)}
              />
            </div>
          ) : (
            <p className="m-0 line-height-3" style={{ color: "var(--orange-600)" }}>
              <i className="pi pi-info-circle mr-2" />
              You have no demand in {unit} that still needs supply. Add one under Supply &amp; demand first.
            </p>
          ))}

        <div className="grid">
          <div className="col-12 sm:col-4 flex flex-column gap-2">
            <label htmlFor="land-request-quantity">Quantity ({unit})</label>
            <InputNumber inputId="land-request-quantity" value={quantity} mode="decimal" maxFractionDigits={3} min={0} placeholder="0" onValueChange={(e) => setQuantity(e.value ?? null)} />
          </div>
          <div className="col-12 sm:col-4 flex flex-column gap-2">
            <label htmlFor="land-request-price">Price (Rs. per {unit})</label>
            <InputNumber
              inputId="land-request-price"
              value={unitPrice}
              mode="decimal"
              minFractionDigits={2}
              maxFractionDigits={2}
              min={0}
              placeholder="0.00"
              onValueChange={(e) => setUnitPrice(e.value ?? null)}
            />
            <small className="text-color-secondary">{total !== null ? `Total ${formatLkr(total)}` : " "}</small>
          </div>
          <div className="col-12 sm:col-4 flex flex-column gap-2">
            <label htmlFor="land-request-date">Needed by</label>
            <Calendar
              inputId="land-request-date"
              value={neededBy}
              onChange={(e) => setNeededBy((e.value as Date | null) ?? null)}
              dateFormat="dd M yy"
              showIcon
              readOnlyInput
              minDate={minDate}
            />
            <small className="text-color-secondary">Free from {formatDue(land.availableFrom)}</small>
          </div>
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="land-request-notes">Message (optional)</label>
          <InputTextarea
            id="land-request-notes"
            value={notes}
            rows={2}
            maxLength={500}
            autoResize
            placeholder="e.g. variety, grade, organic"
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </form>
    </Dialog>
  );
}
