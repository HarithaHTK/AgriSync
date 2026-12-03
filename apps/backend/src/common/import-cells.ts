import { decimals, parseAmount } from "../consumption/consumption-import.js";
import { toDate, toIso } from "../consumption/consumption.rollup.js";
import { normalizeUnit, UNIT_LIST } from "../products/products-import.js";

/**
 * Cell checks shared by the trading-history uploads (My stocks, Orders, My requests). Each pushes a reason onto
 * `reasons` and returns null when the cell is invalid.
 */

const isRealDate = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(toDate(iso).getTime()) && toIso(toDate(iso)) === iso;

export function dateCell(raw: string, label: string, reasons: string[], required = true): string | null {
  if (!raw) {
    if (required) reasons.push(`${label} is required (YYYY-MM-DD).`);
    return null;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) reasons.push(`${label} '${raw}' must be in YYYY-MM-DD format.`);
  else if (!isRealDate(raw)) reasons.push(`${label} '${raw}' isn't a real date.`);
  else return raw;
  return null;
}

export function quantityCell(raw: string, reasons: string[]): number | null {
  const q = parseAmount(raw);
  if (!raw) reasons.push("Quantity is required.");
  else if (q === null || q <= 0) reasons.push(`Quantity '${raw}' must be a number greater than 0.`);
  else if (decimals(raw) > 3) reasons.push("Quantity can have at most 3 decimals.");
  else if (q > 999_999_999) reasons.push("Quantity is too large.");
  else return q;
  return null;
}

export function priceCell(raw: string, reasons: string[]): number | null {
  const p = parseAmount(raw);
  if (!raw) reasons.push("Unit price is required.");
  else if (p === null) reasons.push(`Unit price '${raw}' must be a number (0 or more).`);
  else if (decimals(raw) > 2) reasons.push("Unit price can have at most 2 decimals.");
  else if (p > 9_999_999_999) reasons.push("Unit price is too large.");
  else return p;
  return null;
}

export function unitCell(raw: string, reasons: string[]): string | null {
  const unit = normalizeUnit(raw);
  if (!raw) reasons.push(`Unit is required (one of: ${UNIT_LIST}).`);
  else if (!unit) reasons.push(`Unit '${raw}' isn't supported. Use one of: ${UNIT_LIST}.`);
  return unit;
}

export function textCell(raw: string, label: string, max: number, reasons: string[], required = false): string | null {
  if (!raw) {
    if (required) reasons.push(`${label} is required.`);
    return null;
  }
  if (raw.length > max) reasons.push(`${label} must be at most ${max} characters.`);
  return raw;
}

/** "Delivered" / "delivered " → "delivered" when it's one of `allowed`; else a reason. */
export function choiceCell<T extends string>(raw: string, label: string, allowed: readonly T[], reasons: string[], fallback?: T): T | null {
  const v = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (!v) {
    if (fallback) return fallback;
    reasons.push(`${label} is required (${allowed.join(" or ")}).`);
    return null;
  }
  if ((allowed as readonly string[]).includes(v)) return v as T;
  reasons.push(`${label} '${raw}' isn't valid. Use ${allowed.join(" or ")}.`);
  return null;
}

/** Key for spotting the same deal twice: trader + product + date + quantity + price. */
export const dealKey = (email: string, product: string, date: string, quantity: number, unitPrice: number) =>
  [email.toLowerCase(), product.trim().toLowerCase(), date, quantity.toFixed(3), unitPrice.toFixed(2)].join("|");
