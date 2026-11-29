import { type Checked, pick } from "../common/import.js";
import type { CsvRow } from "../common/csv.js";
import { CONSUMPTION_UNITS } from "../consumption/dto/consumption.dto.js";

export const PRODUCT_COLUMNS = ["name", "category", "unit", "description"] as const;
export const PRODUCT_REQUIRED = ["name", "unit"] as const;

const UNIT_BY_KEY = new Map<string, string>(CONSUMPTION_UNITS.map((u) => [u.toLowerCase(), u]));
/** "KG" → "kg", "l" → "L"; null when not a supported unit. */
export const normalizeUnit = (raw: string) => UNIT_BY_KEY.get(raw.trim().toLowerCase()) ?? null;
export const UNIT_LIST = CONSUMPTION_UNITS.join(", ");

export interface ProductImportValue {
  name: string;
  unit: string;
  description: string | null;
  /** Category name as written; null for none. */
  category: string | null;
  /** True when the category doesn't exist yet and will be created. */
  newCategory: boolean;
}

/**
 * Validates product CSV rows against the user's existing products and categories (case-insensitive).
 * Existing product names and repeats within the file are rejected; unknown categories are created.
 */
export function checkProductRows(
  rows: CsvRow[],
  existingProducts: string[],
  existingCategories: string[],
): Checked<ProductImportValue>[] {
  const taken = new Set(existingProducts.map((n) => n.toLowerCase()));
  const categories = new Map(existingCategories.map((c) => [c.toLowerCase(), c]));
  const seenAt = new Map<string, number>();
  const announced = new Set<string>();

  return rows.map((row) => {
    const values = pick(row, PRODUCT_COLUMNS);
    const reasons: string[] = [];
    const name = values.name;
    const categoryRaw = values.category;
    const description = values.description;

    if (!name) reasons.push("Product name is required.");
    else if (name.length > 100) reasons.push("Product name must be at most 100 characters.");
    else if (taken.has(name.toLowerCase())) reasons.push(`You already have a product named '${name}'.`);
    else if (seenAt.has(name.toLowerCase())) reasons.push(`Duplicate of row ${seenAt.get(name.toLowerCase())} in this file.`);

    const unit = normalizeUnit(values.unit);
    if (!values.unit) reasons.push(`Unit is required (one of: ${UNIT_LIST}).`);
    else if (!unit) reasons.push(`Unit '${values.unit}' isn't supported. Use one of: ${UNIT_LIST}.`);

    if (categoryRaw.length > 60) reasons.push("Category name must be at most 60 characters.");
    if (description.length > 500) reasons.push("Description must be at most 500 characters.");

    if (name && !seenAt.has(name.toLowerCase())) seenAt.set(name.toLowerCase(), row.line);
    if (reasons.length) return { line: row.line, values, ok: false, reasons };

    const notes: string[] = [];
    const existingCategory = categoryRaw ? categories.get(categoryRaw.toLowerCase()) : undefined;
    const newCategory = !!categoryRaw && !existingCategory;
    if (!categoryRaw) notes.push("No category: will be Uncategorized.");
    else if (newCategory) {
      const key = categoryRaw.toLowerCase();
      notes.push(announced.has(key) ? `Goes in new category '${categoryRaw}'.` : `New category '${categoryRaw}' will be created.`);
      announced.add(key);
    } else notes.push(`Goes in your '${existingCategory}' category.`);
    if (unit !== values.unit) notes.push(`Unit '${values.unit}' read as '${unit}'.`);

    return {
      line: row.line,
      values,
      ok: true,
      notes,
      value: {
        name,
        unit: unit!,
        description: description || null,
        category: existingCategory ?? (categoryRaw || null),
        newCategory,
      },
    };
  });
}
