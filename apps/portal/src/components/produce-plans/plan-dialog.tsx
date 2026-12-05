"use client";

import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import { CONSUMPTION_UNITS, type ProducePlan, type Product } from "@/lib/types";
import { fromIsoDate, toIsoDate } from "../consumption/period-dates";
import { FormErrors } from "../form-errors";
import { ProductInput } from "../trade-requests/trade-fields";

const UNIT_OPTIONS = CONSUMPTION_UNITS.map((u) => ({ label: u, value: u }));

/** Plan a crop (no `plan`), or edit one that isn't harvested. */
export function PlanDialog({
  plan,
  products,
  onClose,
  onSaved,
}: {
  plan?: ProducePlan;
  products: Product[];
  onClose: () => void;
  onSaved: (p: ProducePlan) => void;
}) {
  const [product, setProduct] = useState(plan?.product ?? "");
  const [unit, setUnit] = useState(plan?.unit ?? "kg");
  const [quantity, setQuantity] = useState<number | null>(plan?.expectedQuantity ?? null);
  const [planting, setPlanting] = useState<Date | null>(plan?.plantingDate ? fromIsoDate(plan.plantingDate) : null);
  const [from, setFrom] = useState<Date | null>(plan ? fromIsoDate(plan.harvestFrom) : null);
  const [until, setUntil] = useState<Date | null>(plan?.harvestUntil ? fromIsoDate(plan.harvestUntil) : null);
  const [location, setLocation] = useState(plan?.location ?? "");
  const [notes, setNotes] = useState(plan?.notes ?? "");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "plan-form";
  const unitLocked = !!plan?.offers.length;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!product.trim()) problems.push("Enter the product.");
    if (!quantity || quantity <= 0) problems.push("Enter how much you expect to harvest.");
    if (!from) problems.push("Choose when you expect to start harvesting.");
    if (from && until && toIsoDate(until) < toIsoDate(from)) problems.push("The harvest can't end before it starts.");
    if (from && planting && toIsoDate(planting) > toIsoDate(from)) problems.push("The harvest can't start before it's planted.");
    if (problems.length) return setErrors(problems);

    setBusy(true);
    setErrors([]);
    const body = {
      product: product.trim(),
      ...(unitLocked ? {} : { unit }),
      expectedQuantity: quantity,
      plantingDate: planting ? toIsoDate(planting) : plan ? null : undefined,
      harvestFrom: toIsoDate(from!),
      harvestUntil: until ? toIsoDate(until) : plan ? null : undefined,
      location: location.trim(),
      notes: notes.trim(),
    };
    const result = plan
      ? await apiRequest<ProducePlan>("PATCH", `/api/produce-plans/${plan.id}`, body)
      : await apiRequest<ProducePlan>("POST", "/api/produce-plans", body);
    setBusy(false);
    if (result.ok) onSaved(result.data);
    else setErrors(result.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "38rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={plan ? `Edit plan · ${plan.product}` : "Plan a crop"}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="submit" form={formId} label={busy ? "Saving…" : plan ? "Save changes" : "Add plan"} icon="pi pi-check" loading={busy} />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        {!plan && (
          <p className="m-0 text-color-secondary line-height-3">
            What you plan to grow and when you expect to harvest it. It shows under My stocks → Incoming as your own produce, and you can
            put it on the market before you even plant it. When you harvest it, it goes into your stock.
          </p>
        )}
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="plan-product">Product</label>
            <ProductInput id="plan-product" products={products} value={product} onChange={setProduct} onUnit={(u) => !unitLocked && setUnit(u)} />
          </div>
          <div className="col-6 sm:col-3 flex flex-column gap-2">
            <label htmlFor="plan-quantity">Expected</label>
            <InputNumber
              inputId="plan-quantity"
              value={quantity}
              mode="decimal"
              maxFractionDigits={3}
              min={0}
              placeholder="0"
              onValueChange={(e) => setQuantity(e.value ?? null)}
            />
          </div>
          <div className="col-6 sm:col-3 flex flex-column gap-2">
            <label htmlFor="plan-unit">Unit</label>
            <Dropdown inputId="plan-unit" value={unit} options={UNIT_OPTIONS} onChange={(e) => setUnit(e.value as string)} disabled={unitLocked} />
          </div>
          <div className="col-12 sm:col-4 flex flex-column gap-2">
            <label htmlFor="plan-planting">Planting (optional)</label>
            <Calendar
              inputId="plan-planting"
              value={planting}
              onChange={(e) => setPlanting((e.value as Date | null) ?? null)}
              dateFormat="dd M yy"
              showIcon
              showButtonBar
              readOnlyInput
            />
          </div>
          <div className="col-12 sm:col-4 flex flex-column gap-2">
            <label htmlFor="plan-from">Harvest from</label>
            <Calendar
              inputId="plan-from"
              value={from}
              onChange={(e) => setFrom((e.value as Date | null) ?? null)}
              dateFormat="dd M yy"
              showIcon
              readOnlyInput
              minDate={planting ?? undefined}
            />
          </div>
          <div className="col-12 sm:col-4 flex flex-column gap-2">
            <label htmlFor="plan-until">Harvest until (optional)</label>
            <Calendar
              inputId="plan-until"
              value={until}
              onChange={(e) => setUntil((e.value as Date | null) ?? null)}
              dateFormat="dd M yy"
              showIcon
              showButtonBar
              readOnlyInput
              minDate={from ?? undefined}
            />
          </div>
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="plan-location">Field or plot (optional)</label>
          <InputText id="plan-location" value={location} maxLength={100} placeholder="e.g. North field" onChange={(e) => setLocation(e.target.value)} />
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="plan-notes">Notes (optional)</label>
          <InputTextarea id="plan-notes" value={notes} rows={2} maxLength={500} autoResize placeholder="e.g. variety, seed, area" onChange={(e) => setNotes(e.target.value)} />
        </div>
      </form>
    </Dialog>
  );
}
