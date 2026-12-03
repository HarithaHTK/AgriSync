import type { CsvRow } from "../common/csv.js";
import { type Checked, pick } from "../common/import.js";
import { choiceCell, dateCell, priceCell, quantityCell, textCell, unitCell } from "../common/import-cells.js";

export const STOCK_COLUMNS = [
  "product",
  "category",
  "quantity",
  "unit",
  "unit_price",
  "available_from",
  "available_until",
  "location",
  "notes",
  "status",
] as const;
export const STOCK_REQUIRED = ["product", "quantity", "unit", "unit_price", "available_from"] as const;

/** "open" (as a download shows stock on the market) is saved as a draft: uploads never put stock on the market. */
const STATUSES = ["draft", "closed", "open"] as const;

export interface StockImportValue {
  product: string;
  category: string | null;
  quantity: number;
  unit: string;
  unitPrice: number;
  availableFrom: string;
  availableUntil: string | null;
  location: string | null;
  notes: string | null;
  status: "DRAFT" | "CLOSED";
}

/** Keys "product|unit|available_from|quantity|unit_price" of the user's existing stock, for spotting re-uploads. */
export const stockKey = (product: string, unit: string, from: string, quantity: number, unitPrice: number) =>
  [product.trim().toLowerCase(), unit, from, quantity.toFixed(3), unitPrice.toFixed(2)].join("|");

/**
 * Validates My stocks rows. Each becomes a stock entry that isn't on the market: a draft (add it to the market later)
 * or closed (past stock, kept as a record). Status defaults to draft.
 */
export function checkStockRows(rows: CsvRow[], existing: Set<string>): Checked<StockImportValue>[] {
  const inFile = new Map<string, number>();
  return rows.map((row) => {
    const values = pick(row, STOCK_COLUMNS);
    const reasons: string[] = [];
    const product = textCell(values.product, "Product", 100, reasons, true);
    const category = textCell(values.category, "Category", 60, reasons);
    const quantity = quantityCell(values.quantity, reasons);
    const unit = unitCell(values.unit, reasons);
    const unitPrice = priceCell(values.unit_price, reasons);
    const from = dateCell(values.available_from, "Available from", reasons);
    const until = dateCell(values.available_until, "Available until", reasons, false);
    if (from && until && until < from) reasons.push("Available until can't be before available from.");
    const location = textCell(values.location, "Location", 100, reasons);
    const notes = textCell(values.notes, "Notes", 500, reasons);
    const status = choiceCell(values.status, "Status", STATUSES, reasons, "draft");

    if (!reasons.length) {
      const key = stockKey(product!, unit!, from!, quantity!, unitPrice!);
      if (existing.has(key)) reasons.push("Already in My stocks (same product, unit, date, quantity and price).");
      else if (inFile.has(key)) reasons.push(`Same as row ${inFile.get(key)}.`);
      else inFile.set(key, row.line);
    }
    if (reasons.length) return { line: row.line, values, ok: false, reasons };

    const notesOut: string[] = [
      status === "closed"
        ? "Saved as closed: kept as a record, not on the market."
        : status === "open"
          ? "Saved as a draft (uploads never go straight to the market): add it to the market when you're ready."
          : "Saved as a draft: add it to the market when you're ready.",
    ];
    if (unit !== values.unit) notesOut.push(`Unit '${values.unit}' read as '${unit}'.`);
    if (!values.status) notesOut.push("Status defaulted to draft.");
    return {
      line: row.line,
      values,
      ok: true,
      notes: notesOut,
      value: {
        product: product!,
        category,
        quantity: quantity!,
        unit: unit!,
        unitPrice: unitPrice!,
        availableFrom: from!,
        availableUntil: until,
        location,
        notes,
        status: status === "closed" ? "CLOSED" : "DRAFT",
      },
    };
  });
}
