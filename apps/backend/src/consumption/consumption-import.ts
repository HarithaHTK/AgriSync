import { type Checked, pick } from "../common/import.js";
import type { CsvRow } from "../common/csv.js";
import { normalizeUnit, UNIT_LIST } from "../products/products-import.js";
import { checkPeriodDate, type Period, periodEnd, toDate } from "./consumption.rollup.js";

export const CONSUMPTION_COLUMNS = ["period", "date", "product", "quantity", "unit", "unit_price", "amount_spent"] as const;
export const CONSUMPTION_REQUIRED = ["period", "date", "product", "quantity"] as const;

const PERIODS: Record<string, Period> = {
  daily: "DAILY", day: "DAILY", d: "DAILY",
  weekly: "WEEKLY", week: "WEEKLY", w: "WEEKLY",
  monthly: "MONTHLY", month: "MONTHLY", m: "MONTHLY",
};

const lkr = new Intl.NumberFormat("en-LK", { style: "currency", currency: "LKR", minimumFractionDigits: 2 });
export const formatLkr = (n: number) => lkr.format(n).replace(/^LKR\s?/, "Rs. ");
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => toDate(iso).toLocaleDateString("en-GB", { timeZone: "UTC", ...o });

/** "Week 16–22 Nov 2026" / "Nov 2026" for notes on normalized weekly and monthly rows. */
function periodLabel(period: Period, start: string): string {
  if (period === "MONTHLY") return fmt(start, { month: "short", year: "numeric" });
  const end = periodEnd(period, start);
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  return `week ${fmt(start, sameMonth ? { day: "numeric" } : { day: "numeric", month: "short" })}–${fmt(end, { day: "numeric", month: "short", year: "numeric" })}`;
}

/** Strips a leading "Rs." / "LKR", thousands separators and spaces: "Rs. 1,250.50" → "1250.50". */
const cleanAmount = (raw: string) => raw.replace(/^(rs\.?|lkr)\s*/i, "").replace(/[,\s]/g, "");

/** "1,250.50", "Rs. 1250", "LKR 1250" → 1250.5; null when not a plain non-negative number. */
export function parseAmount(raw: string): number | null {
  const s = cleanAmount(raw);
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

/** Decimal places as written, ignoring a currency prefix ("Rs. 1,250.5" → 1). */
export const decimals = (raw: string) => (cleanAmount(raw).split(".")[1] ?? "").length;
const round2 = (n: number) => Math.round(n * 100) / 100;

export interface ConsumptionImportValue {
  period: Period;
  periodStart: string;
  productName: string;
  /** null → a new product will be created (once per name). */
  productId: string | null;
  quantity: number;
  unit: string;
  amountSpent: number;
}

export interface ExistingProduct {
  id: string;
  name: string;
  unit: string;
}

/**
 * Validates consumption CSV rows. Unknown products are created automatically (the row's unit is then
 * required and becomes the default unit). Spend comes from unit_price (× quantity) or amount_spent.
 */
export function checkConsumptionRows(
  rows: CsvRow[],
  products: ExistingProduct[],
  /** Keys "PERIOD:periodStart:productId" of the user's existing entered records. */
  existingRecordKeys: Set<string>,
  today?: string,
): Checked<ConsumptionImportValue>[] {
  const byName = new Map(products.map((p) => [p.name.toLowerCase(), p]));
  /** New products seen earlier in the file → the line that introduces them and their unit. */
  const newProducts = new Map<string, { line: number; unit: string }>();

  return rows.map((row) => {
    const values = pick(row, CONSUMPTION_COLUMNS);
    const reasons: string[] = [];
    const notes: string[] = [];

    const period = PERIODS[values.period.toLowerCase()];
    if (!values.period) reasons.push("Period is required (daily, weekly or monthly).");
    else if (!period) reasons.push(`Period '${values.period}' isn't valid. Use daily, weekly or monthly.`);

    let periodStart = "";
    if (!values.date) reasons.push("Date is required (YYYY-MM-DD).");
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(values.date)) reasons.push(`Date '${values.date}' must be in YYYY-MM-DD format.`);
    else if (period) {
      const result = checkPeriodDate(period, values.date, today);
      if ("error" in result) reasons.push(result.error === "Choose a valid date." ? `'${values.date}' isn't a real date.` : result.error);
      else periodStart = result.start;
    }

    const name = values.product;
    const existing = name ? byName.get(name.toLowerCase()) : undefined;
    if (!name) reasons.push("Product is required.");
    else if (name.length > 100) reasons.push("Product name must be at most 100 characters.");

    const quantity = parseAmount(values.quantity);
    if (!values.quantity) reasons.push("Quantity is required.");
    else if (quantity === null || quantity <= 0) reasons.push(`Quantity '${values.quantity}' must be a number greater than 0.`);
    else if (decimals(values.quantity) > 3) reasons.push("Quantity can have at most 3 decimals.");

    let unit: string | null = null;
    if (values.unit) {
      unit = normalizeUnit(values.unit);
      if (!unit) reasons.push(`Unit '${values.unit}' isn't supported. Use one of: ${UNIT_LIST}.`);
    } else if (existing) {
      unit = existing.unit;
    } else if (name && newProducts.has(name.toLowerCase())) {
      unit = newProducts.get(name.toLowerCase())!.unit;
    } else if (name) {
      reasons.push(`Unit is required for a new product (one of: ${UNIT_LIST}).`);
    }

    const price = values.unit_price ? parseAmount(values.unit_price) : null;
    const total = values.amount_spent ? parseAmount(values.amount_spent) : null;
    if (values.unit_price && price === null) reasons.push(`Unit price '${values.unit_price}' must be a number (0 or more).`);
    if (values.amount_spent && total === null) reasons.push(`Amount spent '${values.amount_spent}' must be a number (0 or more).`);
    if (values.unit_price && price !== null && decimals(values.unit_price) > 2) reasons.push("Unit price can have at most 2 decimals.");
    if (values.amount_spent && total !== null && decimals(values.amount_spent) > 2) reasons.push("Amount spent can have at most 2 decimals.");
    if (!values.unit_price && !values.amount_spent) reasons.push("Give either unit_price or amount_spent.");

    let amountSpent: number | null = null;
    if (quantity !== null && quantity > 0) {
      const fromPrice = price !== null ? round2(quantity * price) : null;
      if (fromPrice !== null && total !== null && Math.abs(fromPrice - total) > 0.01) {
        reasons.push(`unit_price × quantity = ${formatLkr(fromPrice)}, but amount_spent is ${formatLkr(total)}. Fix one or leave one empty.`);
      } else amountSpent = total ?? fromPrice;
      if (amountSpent !== null && amountSpent > 9_999_999_999) reasons.push("Amount spent is too large.");
    }

    if (reasons.length) return { line: row.line, values, ok: false, reasons };

    // Accepted: explain what will happen.
    if (period !== "DAILY") notes.push(`Stored as ${periodLabel(period!, periodStart)}.`);
    if (!existing) {
      const seen = newProducts.get(name.toLowerCase());
      if (seen) notes.push(`Uses new product '${name}' (created from row ${seen.line}).`);
      else {
        notes.push(`New product '${name}' will be created (uncategorized, unit ${unit}).`);
        newProducts.set(name.toLowerCase(), { line: row.line, unit: unit! });
      }
    }
    if (!values.unit) notes.push(`Unit defaulted to ${unit}.`);
    else if (unit !== values.unit) notes.push(`Unit '${values.unit}' read as '${unit}'.`);
    if (price !== null && total === null) notes.push(`Spent calculated: ${quantity} × ${formatLkr(price)} = ${formatLkr(amountSpent!)}.`);
    if (existing && existingRecordKeys.has(`${period}:${periodStart}:${existing.id}`)) {
      notes.push("Adds to an existing record for this product in this period.");
    }

    return {
      line: row.line,
      values,
      ok: true,
      notes,
      value: {
        period: period!,
        periodStart,
        productName: existing?.name ?? name,
        productId: existing?.id ?? null,
        quantity: quantity!,
        unit: unit!,
        amountSpent: amountSpent!,
      },
    };
  });
}
