"use client";

import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { InputTextarea } from "primereact/inputtextarea";
import { SelectButton } from "primereact/selectbutton";
import { type FormEvent, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import {
  CONSUMPTION_PERIODS,
  CONSUMPTION_UNITS,
  type ConsumptionPeriod,
  type Demand,
  type DemandFulfillment,
  PERIOD_LABELS,
  type Product,
} from "@/lib/types";
import { fromIsoDate, mondayOf, periodHint, toIsoDate } from "../consumption/period-dates";
import { productGroups } from "../consumption/product-options";
import { FormErrors } from "../form-errors";
import { formatQty, milli, periodRange, weekRangeHint } from "./demand-utils";

const UNIT_OPTIONS = CONSUMPTION_UNITS.map((u) => ({ label: u, value: u }));
const PERIOD_OPTIONS = CONSUMPTION_PERIODS.map((p) => ({ label: PERIOD_LABELS[p], value: p }));
const FULFILLMENT_OPTIONS: { label: string; value: DemandFulfillment }[] = [
  { label: "All at once", value: "AT_ONCE" },
  { label: "In portions", value: "PORTIONS" },
];

interface PortionDraft {
  key: number;
  date: Date | null;
  quantity: number | null;
}

let nextKey = 1;

/** Add a demand (no `demand`) or edit one. The product is fixed when editing. */
export function DemandDialog({
  demand,
  products,
  onClose,
  onSaved,
}: {
  demand?: Demand;
  products: Product[];
  onClose: () => void;
  onSaved: (d: Demand) => void;
}) {
  const [productId, setProductId] = useState<string | null>(demand?.productId ?? null);
  const [period, setPeriod] = useState<ConsumptionPeriod>(demand?.period ?? "WEEKLY");
  // A new demand is weekly by default, so it starts on the current calendar week (Monday to Sunday).
  const [date, setDate] = useState<Date | null>(() => (demand ? fromIsoDate(demand.periodStart) : mondayOf(new Date())));
  const weekPicker = useRef<Calendar>(null);
  const [quantity, setQuantity] = useState<number | null>(demand?.quantity ?? null);
  const [unit, setUnit] = useState(demand?.unit ?? "kg");
  const [fulfillment, setFulfillment] = useState<DemandFulfillment>(demand?.fulfillment ?? "AT_ONCE");
  const [portions, setPortions] = useState<PortionDraft[]>(
    () => demand?.portions.map((p) => ({ key: nextKey++, date: fromIsoDate(p.dueDate), quantity: p.quantity })) ?? [],
  );
  const [notes, setNotes] = useState(demand?.notes ?? "");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "demand-form";
  const unitOf = new Map(products.map((p) => [p.id, p.unit]));

  const splittable = period !== "DAILY";
  const usePortions = splittable && fulfillment === "PORTIONS";
  const range = date ? periodRange(period, toIsoDate(date)) : null;
  const allocated = portions.reduce((n, p) => n + milli(p.quantity ?? 0), 0) / 1000;
  const left = (milli(quantity ?? 0) - milli(allocated)) / 1000;

  function updatePortion(key: number, change: Partial<PortionDraft>) {
    setPortions((list) => list.map((p) => (p.key === key ? { ...p, ...change } : p)));
  }

  /** New portion: the day after the last one (inside the period), holding whatever is left to allocate. */
  function addPortion() {
    if (!range) return;
    const last = portions.reduce<string | null>((max, p) => {
      const iso = p.date ? toIsoDate(p.date) : null;
      return iso && (!max || iso > max) ? iso : max;
    }, null);
    let next = range.start;
    if (last) {
      const d = fromIsoDate(last);
      d.setDate(d.getDate() + 1);
      next = toIsoDate(d) > range.end ? range.end : toIsoDate(d);
    }
    setPortions((list) => [...list, { key: nextKey++, date: fromIsoDate(next), quantity: left > 0 ? left : null }]);
  }

  function checkPortions(problems: string[]) {
    if (!range) return;
    if (!portions.length) return problems.push("Add at least one portion, or choose to fill it all at once.");
    const days = new Set<string>();
    for (const p of portions) {
      if (!p.date || !p.quantity || p.quantity <= 0) return problems.push("Give each portion a day and a quantity above 0.");
      const iso = toIsoDate(p.date);
      if (iso < range.start || iso > range.end) return problems.push("Each portion's day must be within the period.");
      if (days.has(iso)) return problems.push("Two portions are on the same day; combine them into one.");
      days.add(iso);
    }
    if (milli(allocated) !== milli(quantity ?? 0)) {
      problems.push(`Portions add up to ${formatQty(allocated)} ${unit}, but the demand is ${formatQty(quantity ?? 0)} ${unit}.`);
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!demand && !productId) problems.push("Choose a product.");
    if (!date) problems.push("Choose a date.");
    if (!quantity || quantity <= 0) problems.push("Enter the quantity needed.");
    if (usePortions && !problems.length) checkPortions(problems);
    if (problems.length) return setErrors(problems);

    const body = {
      period,
      date: toIsoDate(date!),
      quantity,
      unit,
      fulfillment: usePortions ? "PORTIONS" : "AT_ONCE",
      portions: usePortions ? portions.map((p) => ({ dueDate: toIsoDate(p.date!), quantity: p.quantity })) : [],
      notes: notes.trim(),
    };
    setBusy(true);
    setErrors([]);
    const result = demand
      ? await apiRequest<Demand>("PATCH", `/api/demands/${demand.id}`, body)
      : await apiRequest<Demand>("POST", "/api/demands", { productId, ...body });
    setBusy(false);
    if (result.ok) onSaved(result.data);
    else setErrors(result.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "40rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={demand ? `Edit demand · ${demand.product}` : "Add demand"}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button
            type="submit"
            form={formId}
            label={busy ? "Saving…" : demand ? "Save changes" : "Add demand"}
            icon="pi pi-check"
            loading={busy}
          />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <div className="flex flex-column gap-2">
          <label htmlFor="demand-product">Product</label>
          <Dropdown
            inputId="demand-product"
            value={productId}
            options={productGroups(products)}
            optionGroupLabel="label"
            optionGroupChildren="items"
            placeholder={demand ? demand.product : products.length ? "Choose a product" : "No products yet"}
            filter
            emptyFilterMessage="No matching products"
            disabled={!!demand}
            onChange={(e) => {
              setProductId(e.value as string);
              setUnit(unitOf.get(e.value as string) ?? unit);
            }}
          />
        </div>
        <div className="grid">
          <div className="col-12 md:col-6 flex flex-column gap-2">
            <span id="demand-period-label">Needed</span>
            <SelectButton
              aria-labelledby="demand-period-label"
              value={period}
              options={PERIOD_OPTIONS}
              allowEmpty={false}
              onChange={(e) => e.value && setPeriod(e.value as ConsumptionPeriod)}
            />
          </div>
          <div className="col-12 md:col-6 flex flex-column gap-2">
            <label htmlFor="demand-date">
              {period === "DAILY" ? "Day" : period === "WEEKLY" ? "Week (7 days)" : "Month"}
            </label>
            {period === "WEEKLY" ? (
              <Calendar
                key="week"
                ref={weekPicker}
                inputId="demand-date"
                selectionMode="range"
                value={range ? [fromIsoDate(range.start), fromIsoDate(range.end)] : null}
                onChange={(e) => {
                  // Whatever day is clicked starts the 7 days, so the range is always exactly a week long.
                  const picked = (e.value as (Date | null)[] | null)?.[0] ?? null;
                  setDate(picked);
                  if (picked) weekPicker.current?.hide();
                }}
                dateFormat="dd M yy"
                showIcon
                readOnlyInput
              />
            ) : (
              <Calendar
                key={period /* remount so the month view resets cleanly */}
                inputId="demand-date"
                value={date}
                onChange={(e) => setDate((e.value as Date | null) ?? null)}
                view={period === "MONTHLY" ? "month" : "date"}
                dateFormat={period === "MONTHLY" ? "MM yy" : "dd M yy"}
                showIcon
                readOnlyInput
              />
            )}
          </div>
        </div>
        {date && (
          <small className="text-color-secondary -mt-2">
            {period === "WEEKLY" ? `${weekRangeHint(toIsoDate(date))} · pick any day to start the 7 days there` : periodHint(period, date)}
          </small>
        )}
        <div className="grid">
          <div className="col-12 sm:col-8 flex flex-column gap-2">
            <label htmlFor="demand-quantity">Total quantity needed</label>
            <InputNumber
              inputId="demand-quantity"
              value={quantity}
              mode="decimal"
              maxFractionDigits={3}
              min={0}
              placeholder="0"
              onValueChange={(e) => setQuantity(e.value ?? null)}
            />
          </div>
          <div className="col-12 sm:col-4 flex flex-column gap-2">
            <label htmlFor="demand-unit">Unit</label>
            <Dropdown inputId="demand-unit" value={unit} options={UNIT_OPTIONS} onChange={(e) => setUnit(e.value)} />
          </div>
        </div>

        {splittable && (
          <div className="flex flex-column gap-2">
            <span id="demand-fulfil-label">How should it be supplied?</span>
            <SelectButton
              aria-labelledby="demand-fulfil-label"
              value={fulfillment}
              options={FULFILLMENT_OPTIONS}
              allowEmpty={false}
              onChange={(e) => {
                if (!e.value) return;
                setFulfillment(e.value as DemandFulfillment);
                if (e.value === "PORTIONS" && !portions.length) addPortion();
              }}
            />
            <small className="text-color-secondary line-height-3">
              {usePortions
                ? `Split the ${period === "WEEKLY" ? "week" : "month"}'s demand into portions, each needed by a day. Portions must add up to the total.`
                : `The whole quantity is supplied in one go during the ${period === "WEEKLY" ? "week" : "month"}.`}
            </small>
          </div>
        )}

        {usePortions && range && (
          <div className="flex flex-column gap-2">
            {portions.map((p, i) => (
              <div key={p.key} className="flex align-items-end gap-2">
                <div className="flex flex-column gap-1 flex-1">
                  {i === 0 && <small className="text-color-secondary">Needed by</small>}
                  <Calendar
                    value={p.date}
                    onChange={(e) => updatePortion(p.key, { date: (e.value as Date | null) ?? null })}
                    minDate={fromIsoDate(range.start)}
                    maxDate={fromIsoDate(range.end)}
                    dateFormat="D, dd M yy"
                    readOnlyInput
                    aria-label={`Portion ${i + 1} day`}
                  />
                </div>
                <div className="flex flex-column gap-1 flex-1">
                  {i === 0 && <small className="text-color-secondary">Quantity ({unit})</small>}
                  <InputNumber
                    value={p.quantity}
                    mode="decimal"
                    maxFractionDigits={3}
                    min={0}
                    placeholder="0"
                    aria-label={`Portion ${i + 1} quantity`}
                    onValueChange={(e) => updatePortion(p.key, { quantity: e.value ?? null })}
                  />
                </div>
                <Button
                  type="button"
                  icon="pi pi-times"
                  rounded
                  text
                  severity="danger"
                  aria-label={`Remove portion ${i + 1}`}
                  onClick={() => setPortions((list) => list.filter((x) => x.key !== p.key))}
                />
              </div>
            ))}
            <div className="flex align-items-center justify-content-between gap-2 flex-wrap">
              <Button type="button" label="Add portion" icon="pi pi-plus" text size="small" onClick={addPortion} />
              <small className={left === 0 ? "text-color-secondary" : "app-error-text"}>
                Allocated {formatQty(allocated)} of {formatQty(quantity ?? 0)} {unit}
                {left > 0 ? ` · ${formatQty(left)} left` : left < 0 ? ` · ${formatQty(-left)} too many` : ""}
              </small>
            </div>
          </div>
        )}

        <div className="flex flex-column gap-2">
          <label htmlFor="demand-notes">Notes (optional)</label>
          <InputTextarea id="demand-notes" value={notes} rows={2} maxLength={500} autoResize onChange={(e) => setNotes(e.target.value)} />
        </div>
      </form>
    </Dialog>
  );
}
