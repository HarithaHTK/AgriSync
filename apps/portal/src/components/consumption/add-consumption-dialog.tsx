"use client";

import Link from "next/link";
import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { Message } from "primereact/message";
import { SelectButton } from "primereact/selectbutton";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import {
  CONSUMPTION_PERIODS,
  CONSUMPTION_UNITS,
  type ConsumptionPeriod,
  type ConsumptionRow,
  calcSpent,
  formatLkr,
  PERIOD_LABELS,
  type Product,
} from "@/lib/types";
import { FormErrors } from "../form-errors";
import { fromIsoDate, normalizedStart, periodHint, toIsoDate } from "./period-dates";
import { productGroups } from "./product-options";

interface Line {
  key: number;
  productId: string | null;
  quantity: number | null;
  unit: string;
  /** LKR per unit; amount spent is calculated from it. */
  unitPrice: number | null;
  /**
   * Exact spend carried over from a system-calculated total. Used as-is until quantity or unit price
   * change, so deriving a unit price (e.g. 1000 / 3) never shifts the amount by rounding.
   */
  fixedSpent?: number;
}

/** Opening state, e.g. from "Edit" on a calculated row or "Review & edit week". */
export interface AddConsumptionInitial {
  period: ConsumptionPeriod;
  /** YYYY-MM-DD, any day in the period. */
  date: string;
  /** Calculated rows to pre-fill as lines. */
  rows?: ConsumptionRow[];
  /** Period and date are fixed (the record must land in this exact period). */
  lockPeriod?: boolean;
  header?: string;
}

const PERIOD_OPTIONS = CONSUMPTION_PERIODS.map((p) => ({ label: PERIOD_LABELS[p], value: p }));
const UNIT_OPTIONS = CONSUMPTION_UNITS.map((u) => ({ label: u, value: u }));

let nextKey = 0;
const newLine = (): Line => ({ key: nextKey++, productId: null, quantity: null, unit: "kg", unitPrice: null });

const spentOf = (l: Line) => l.fixedSpent ?? calcSpent(l.quantity, l.unitPrice);
const isBlank = (l: Line) => !l.productId && l.quantity === null && l.unitPrice === null;

/** A form line pre-filled from a calculated row (unit price derived; the exact total kept in fixedSpent). */
function lineFromRow(r: ConsumptionRow, products: Product[]): Line {
  return {
    key: nextKey++,
    productId: r.productId ?? products.find((p) => p.name.toLowerCase() === r.product.toLowerCase())?.id ?? null,
    quantity: r.quantity,
    unit: r.unit,
    unitPrice: r.quantity > 0 ? Math.round((r.amountSpent / r.quantity) * 100) / 100 : 0,
    fixedSpent: r.amountSpent,
  };
}

/** Add one or more products used during a day, week or month, with what was spent (LKR). */
export function AddConsumptionDialog({
  defaultPeriod,
  products,
  calculatedByPeriod = {},
  initial,
  onClose,
  onSaved,
}: {
  defaultPeriod: ConsumptionPeriod;
  products: Product[];
  /** Calculated rows the user hasn't entered yet, keyed "PERIOD:periodStart" (see reconcile.ts). */
  calculatedByPeriod?: Record<string, ConsumptionRow[]>;
  initial?: AddConsumptionInitial;
  onClose: () => void;
  onSaved: (count: number, period: ConsumptionPeriod) => void;
}) {
  const calculatedFor = (p: ConsumptionPeriod, d: Date | null) =>
    d && p !== "DAILY" ? (calculatedByPeriod[`${p}:${normalizedStart(p, toIsoDate(d))}`] ?? []) : [];

  const [period, setPeriod] = useState<ConsumptionPeriod>(initial?.period ?? defaultPeriod);
  const [date, setDate] = useState<Date | null>(() => (initial ? fromIsoDate(initial.date) : new Date()));
  const [lines, setLines] = useState<Line[]>(() => {
    const rows = initial?.rows ?? calculatedFor(initial?.period ?? defaultPeriod, initial ? fromIsoDate(initial.date) : new Date());
    return rows.length ? rows.map((r) => lineFromRow(r, products)) : [newLine()];
  });
  /** Set while the lines hold system-calculated values the user hasn't edited yet. */
  const [prefilled, setPrefilled] = useState(() => lines.some((l) => l.fixedSpent !== undefined));
  const locked = !!initial?.lockPeriod;
  /** Any manual change to the lines; once set, picking another period never replaces them. */
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "add-consumption";
  const today = new Date();
  const groups = productGroups(products);
  const unitOf = new Map(products.map((p) => [p.id, p.unit]));

  const update = (key: number, patch: Partial<Line>) => {
    setDirty(true);
    setLines((ls) =>
      ls.map((l) =>
        l.key !== key
          ? l
          : // Editing quantity or price switches the line from the carried-over total to quantity × price.
            { ...l, ...patch, ...("quantity" in patch || "unitPrice" in patch ? { fixedSpent: undefined } : {}) },
      ),
    );
  };

  /** Pre-fill from the system's calculated totals when the user picks an already-calculated week/month. */
  function choosePeriod(nextPeriod: ConsumptionPeriod, nextDate: Date | null) {
    setPeriod(nextPeriod);
    setDate(nextDate);
    const rows = calculatedFor(nextPeriod, nextDate);
    if (dirty && !lines.every(isBlank)) return; // never overwrite what the user typed
    if (rows.length) {
      setLines(rows.map((r) => lineFromRow(r, products)));
      setPrefilled(true);
    } else if (prefilled) {
      setLines([newLine()]);
      setPrefilled(false);
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!date) problems.push("Choose a date.");
    lines.forEach((l, i) => {
      const n = lines.length > 1 ? ` (line ${i + 1})` : "";
      if (!l.productId) problems.push(`Choose a product${n}.`);
      if (!l.quantity || l.quantity <= 0) problems.push(`Quantity must be greater than 0${n}.`);
      if (l.unitPrice === null || l.unitPrice < 0) problems.push(`Enter the unit price${n}.`);
    });
    if (problems.length) return setErrors(problems);

    setBusy(true);
    setErrors([]);
    const result = await apiRequest<ConsumptionRow[]>("POST", "/api/consumption", {
      period,
      date: toIsoDate(date!),
      items: lines.map(({ productId, quantity, unit, unitPrice, fixedSpent }) => ({
        productId,
        quantity,
        unit,
        amountSpent: spentOf({ key: 0, productId, quantity, unit, unitPrice, fixedSpent }),
      })),
    });
    setBusy(false);
    if (result.ok) onSaved(result.data.length, period);
    // Nested validation messages arrive as "items.0.Choose one of your products." → "Line 1: Choose one of your products."
    else setErrors(result.errors.map((m) => m.replace(/^items\.(\d+)\./, (_, i: string) => `Line ${Number(i) + 1}: `)));
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "48rem" }}
      breakpoints={{ "960px": "90vw", "640px": "95vw" }}
      header={initial?.header ?? "Add consumption"}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button
            type="submit"
            form={formId}
            label={busy ? "Saving…" : "Save"}
            icon="pi pi-check"
            loading={busy}
            disabled={products.length === 0}
          />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-4" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />

        <div className="grid">
          <div className="col-12 md:col-6 flex flex-column gap-2">
            <span id="period-label">Period</span>
            <SelectButton
              aria-labelledby="period-label"
              value={period}
              options={PERIOD_OPTIONS}
              allowEmpty={false}
              disabled={locked}
              onChange={(e) => e.value && choosePeriod(e.value as ConsumptionPeriod, date)}
            />
          </div>
          <div className="col-12 md:col-6 flex flex-column gap-2">
            <label htmlFor="consumption-date">
              {period === "DAILY" ? "Day" : period === "WEEKLY" ? "Any day in the week" : "Month"}
            </label>
            <Calendar
              key={period /* remount so the month view resets cleanly */}
              inputId="consumption-date"
              value={date}
              onChange={(e) => choosePeriod(period, (e.value as Date | null) ?? null)}
              disabled={locked}
              view={period === "MONTHLY" ? "month" : "date"}
              dateFormat={period === "MONTHLY" ? "MM yy" : "dd M yy"}
              maxDate={today}
              showIcon
              readOnlyInput
            />
            <small className="text-color-secondary">{periodHint(period, date)}</small>
          </div>
        </div>

        <fieldset className="border-1 surface-border border-round p-3 m-0 flex flex-column gap-3">
          <legend className="px-2 font-medium">Products used</legend>
          {prefilled && products.length > 0 && (
            <Message
              severity="info"
              className="w-full justify-content-start"
              text={`Pre-filled from the system-calculated totals for this ${period === "MONTHLY" ? "month" : "week"}. Change what's needed and save. Products you've already entered for this ${period === "MONTHLY" ? "month" : "week"} aren't included; edit those from the table.`}
            />
          )}
          {products.length === 0 ? (
            <Message
              severity="info"
              className="w-full justify-content-start"
              content={
                <span>
                  You don&apos;t have any products yet.{" "}
                  <Link href="/dashboard/products" className="font-semibold">
                    Add your products
                  </Link>{" "}
                  first, then record what you used.
                </span>
              }
            />
          ) : (
            <>
              {lines.map((l, i) => (
                <div key={l.key} className="grid align-items-end">
                  <div className="col-12 md:col-3 flex flex-column gap-2">
                    <label htmlFor={`product-${l.key}`}>Product</label>
                    <Dropdown
                      inputId={`product-${l.key}`}
                      value={l.productId}
                      options={groups}
                      optionGroupLabel="label"
                      optionGroupChildren="items"
                      placeholder="Choose a product"
                      filter
                      emptyFilterMessage="No matching products"
                      onChange={(e) =>
                        // Pre-fill the product's default unit; the user can still change it.
                        update(l.key, { productId: e.value as string, unit: unitOf.get(e.value as string) ?? l.unit })
                      }
                    />
                  </div>
                  <div className="col-4 md:col-2 flex flex-column gap-2">
                    <label htmlFor={`quantity-${l.key}`}>Quantity</label>
                    <InputNumber
                      inputId={`quantity-${l.key}`}
                      value={l.quantity}
                      min={0}
                      maxFractionDigits={3}
                      onValueChange={(e) => update(l.key, { quantity: e.value ?? null })}
                      inputClassName="w-full"
                    />
                  </div>
                  <div className="col-4 md:col-2 flex flex-column gap-2">
                    <label htmlFor={`unit-${l.key}`}>Unit</label>
                    <Dropdown
                      inputId={`unit-${l.key}`}
                      value={l.unit}
                      options={UNIT_OPTIONS}
                      onChange={(e) => update(l.key, { unit: e.value as string })}
                    />
                  </div>
                  <div className="col-4 md:col-2 flex flex-column gap-2">
                    <label htmlFor={`price-${l.key}`} title={`Price per ${l.unit}`}>
                      Unit price (Rs.)
                    </label>
                    <InputNumber
                      inputId={`price-${l.key}`}
                      value={l.unitPrice}
                      min={0}
                      minFractionDigits={0}
                      maxFractionDigits={2}
                      placeholder={`per ${l.unit}`}
                      onValueChange={(e) => update(l.key, { unitPrice: e.value ?? null })}
                      inputClassName="w-full"
                    />
                  </div>
                  <div className="col-10 md:col-2 flex flex-column gap-2">
                    <span id={`spent-label-${l.key}`}>Spent</span>
                    <output className="app-calc-field" aria-labelledby={`spent-label-${l.key}`} aria-live="polite">
                      {(() => {
                        const spent = spentOf(l);
                        return spent === null ? <span className="text-color-secondary">—</span> : formatLkr(spent);
                      })()}
                    </output>
                  </div>
                  <div className="col-2 md:col-1 flex justify-content-end">
                    <Button
                      type="button"
                      icon="pi pi-times"
                      rounded
                      text
                      severity="secondary"
                      aria-label={`Remove line ${i + 1}`}
                      disabled={lines.length === 1}
                      onClick={() => {
                          setDirty(true);
                          setLines((ls) => ls.filter((x) => x.key !== l.key));
                        }}
                    />
                  </div>
                </div>
              ))}
              <div className="flex flex-wrap align-items-center justify-content-between gap-2">
                <Button
                  type="button"
                  label="Add another product"
                  icon="pi pi-plus"
                  text
                  disabled={lines.length >= 50}
                  onClick={() => {
                    setDirty(true);
                    setLines((ls) => [...ls, newLine()]);
                  }}
                />
                <span>
                  <span className="text-color-secondary">Total spent: </span>
                  <strong>{formatLkr(lines.reduce((sum, l) => sum + (spentOf(l) ?? 0), 0))}</strong>
                </span>
              </div>
            </>
          )}
        </fieldset>
      </form>
    </Dialog>
  );
}
