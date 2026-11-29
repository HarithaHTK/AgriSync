import { type Checked, pick } from "../common/import.js";
import type { CsvRow } from "../common/csv.js";
import { decimals, formatLkr, parseAmount } from "../consumption/consumption-import.js";
import { checkPeriodDate } from "../consumption/consumption.rollup.js";
import { normalizeUnit, UNIT_LIST } from "../products/products-import.js";

export const PRICE_COLUMNS = ["date", "product", "unit", "unit_price"] as const;
export const PRICE_REQUIRED = ["date", "product", "unit_price"] as const;

export interface PriceImportValue {
  date: string;
  productName: string;
  /** null → a new product will be created (once per name). */
  productId: string | null;
  unit: string;
  unitPrice: number;
  /** The price already logged for this product on this day, which this row replaces. */
  replacesId: string | null;
}

export interface ExistingProduct {
  id: string;
  name: string;
  unit: string;
}

export interface ExistingPrice {
  id: string;
  productId: string;
  date: string; // YYYY-MM-DD
  unit: string;
  unitPrice: number;
}

/**
 * Validates price CSV rows: one price per product per day. Unknown products are created (the row's unit is
 * then required and becomes the default unit). A price already logged for that product and day is replaced;
 * a product + day repeated in the file is rejected after its first row.
 */
export function checkPriceRows(
  rows: CsvRow[],
  products: ExistingProduct[],
  prices: ExistingPrice[],
  today?: string,
): Checked<PriceImportValue>[] {
  const byName = new Map(products.map((p) => [p.name.toLowerCase(), p]));
  const existingPrices = new Map(prices.map((p) => [`${p.productId}:${p.date}`, p]));
  /** New products seen earlier in the file → the line that introduces them and their unit. */
  const newProducts = new Map<string, { line: number; unit: string }>();
  /** "product name (lowercase):date" → line, to catch repeats in the file. */
  const seenDays = new Map<string, number>();

  return rows.map((row) => {
    const values = pick(row, PRICE_COLUMNS);
    const reasons: string[] = [];
    const notes: string[] = [];

    let date = "";
    if (!values.date) reasons.push("Date is required (YYYY-MM-DD).");
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(values.date)) reasons.push(`Date '${values.date}' must be in YYYY-MM-DD format.`);
    else {
      const result = checkPeriodDate("DAILY", values.date, today);
      if ("error" in result) {
        reasons.push(result.error === "Choose a valid date." ? `'${values.date}' isn't a real date.` : "Date can't be in the future.");
      } else date = result.start;
    }

    const name = values.product;
    const existing = name ? byName.get(name.toLowerCase()) : undefined;
    if (!name) reasons.push("Product is required.");
    else if (name.length > 100) reasons.push("Product name must be at most 100 characters.");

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
    if (!values.unit_price) reasons.push("Unit price is required.");
    else if (price === null) reasons.push(`Unit price '${values.unit_price}' must be a number (0 or more).`);
    else if (decimals(values.unit_price) > 2) reasons.push("Unit price can have at most 2 decimals.");
    else if (price > 9_999_999_999) reasons.push("Unit price is too large.");

    const dayKey = name && date ? `${name.toLowerCase()}:${date}` : null;
    if (dayKey && seenDays.has(dayKey)) {
      reasons.push(`Row ${seenDays.get(dayKey)} already has a price for '${name}' on ${date}. One price per product per day.`);
    }

    if (reasons.length) return { line: row.line, values, ok: false, reasons };
    seenDays.set(dayKey!, row.line);

    // Accepted: explain what will happen.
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
    const old = existing ? existingPrices.get(`${existing.id}:${date}`) : undefined;
    if (old) notes.push(`Replaces the price already logged for this day (${formatLkr(old.unitPrice)} / ${old.unit}).`);

    return {
      line: row.line,
      values,
      ok: true,
      notes,
      value: {
        date,
        productName: existing?.name ?? name,
        productId: existing?.id ?? null,
        unit: unit!,
        unitPrice: price!,
        replacesId: old?.id ?? null,
      },
    };
  });
}
