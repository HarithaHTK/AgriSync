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
  PERIOD_LABELS,
  type Product,
} from "@/lib/types";
import { FormErrors } from "../form-errors";

interface Line {
  key: number;
  productId: string | null;
  quantity: number | null;
  unit: string;
  amountSpent: number | null;
}

const PERIOD_OPTIONS = CONSUMPTION_PERIODS.map((p) => ({ label: PERIOD_LABELS[p], value: p }));
const UNIT_OPTIONS = CONSUMPTION_UNITS.map((u) => ({ label: u, value: u }));

let nextKey = 0;
const newLine = (): Line => ({ key: nextKey++, productId: null, quantity: null, unit: "kg", amountSpent: null });

/** Product dropdown options grouped by category (uncategorized last). */
function productGroups(products: Product[]) {
  const groups = new Map<string, { label: string; items: { label: string; value: string }[] }>();
  for (const p of products) {
    const label = p.category?.name ?? "Uncategorized";
    const group = groups.get(label) ?? { label, items: [] };
    group.items.push({ label: p.name, value: p.id });
    groups.set(label, group);
  }
  return [...groups.values()].sort(
    (a, b) => Number(a.label === "Uncategorized") - Number(b.label === "Uncategorized") || a.label.localeCompare(b.label),
  );
}

/** Local calendar date → "YYYY-MM-DD" (the picker works in local time). */
const toIsoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function mondayOf(d: Date): Date {
  const m = new Date(d);
  m.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return m;
}

function periodHint(period: ConsumptionPeriod, d: Date | null): string {
  if (!d) return "";
  const fmt = (x: Date, o: Intl.DateTimeFormatOptions) => x.toLocaleDateString("en-GB", o);
  if (period === "WEEKLY") {
    const mon = mondayOf(d);
    const sun = new Date(mon);
    sun.setDate(mon.getDate() + 6);
    return `Week of ${fmt(mon, { weekday: "short", day: "numeric", month: "short" })} – ${fmt(sun, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}`;
  }
  if (period === "MONTHLY") return `Whole of ${fmt(d, { month: "long", year: "numeric" })}`;
  return fmt(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

/** Add one or more products used during a day, week or month, with what was spent (LKR). */
export function AddConsumptionDialog({
  defaultPeriod,
  products,
  onClose,
  onSaved,
}: {
  defaultPeriod: ConsumptionPeriod;
  products: Product[];
  onClose: () => void;
  onSaved: (count: number, period: ConsumptionPeriod) => void;
}) {
  const [period, setPeriod] = useState<ConsumptionPeriod>(defaultPeriod);
  const [date, setDate] = useState<Date | null>(new Date());
  const [lines, setLines] = useState<Line[]>(() => [newLine()]);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "add-consumption";
  const today = new Date();
  const groups = productGroups(products);
  const unitOf = new Map(products.map((p) => [p.id, p.unit]));

  const update = (key: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!date) problems.push("Choose a date.");
    lines.forEach((l, i) => {
      const n = lines.length > 1 ? ` (line ${i + 1})` : "";
      if (!l.productId) problems.push(`Choose a product${n}.`);
      if (!l.quantity || l.quantity <= 0) problems.push(`Quantity must be greater than 0${n}.`);
      if (l.amountSpent === null || l.amountSpent < 0) problems.push(`Enter the amount spent${n}.`);
    });
    if (problems.length) return setErrors(problems);

    setBusy(true);
    setErrors([]);
    const result = await apiRequest<ConsumptionRow[]>("POST", "/api/consumption", {
      period,
      date: toIsoDate(date!),
      items: lines.map(({ productId, quantity, unit, amountSpent }) => ({ productId, quantity, unit, amountSpent })),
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
      header="Add consumption"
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
              onChange={(e) => e.value && setPeriod(e.value as ConsumptionPeriod)}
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
              onChange={(e) => setDate((e.value as Date | null) ?? null)}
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
                  <div className="col-12 md:col-4 flex flex-column gap-2">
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
                  <div className="col-6 md:col-2 flex flex-column gap-2">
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
                  <div className="col-6 md:col-2 flex flex-column gap-2">
                    <label htmlFor={`unit-${l.key}`}>Unit</label>
                    <Dropdown
                      inputId={`unit-${l.key}`}
                      value={l.unit}
                      options={UNIT_OPTIONS}
                      onChange={(e) => update(l.key, { unit: e.value as string })}
                    />
                  </div>
                  <div className="col-10 md:col-3 flex flex-column gap-2">
                    <label htmlFor={`amount-${l.key}`}>Spent (Rs.)</label>
                    <InputNumber
                      inputId={`amount-${l.key}`}
                      value={l.amountSpent}
                      min={0}
                      minFractionDigits={0}
                      maxFractionDigits={2}
                      onValueChange={(e) => update(l.key, { amountSpent: e.value ?? null })}
                      inputClassName="w-full"
                    />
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
                      onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                    />
                  </div>
                </div>
              ))}
              <div>
                <Button
                  type="button"
                  label="Add another product"
                  icon="pi pi-plus"
                  text
                  disabled={lines.length >= 50}
                  onClick={() => setLines((ls) => [...ls, newLine()])}
                />
              </div>
            </>
          )}
        </fieldset>
      </form>
    </Dialog>
  );
}
