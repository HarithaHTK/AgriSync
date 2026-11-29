import type { Product } from "@/lib/types";

export interface ProductOptionGroup {
  label: string;
  items: { label: string; value: string }[];
}

/** Product dropdown options grouped by category (uncategorized last). */
export function productGroups(products: Product[]): ProductOptionGroup[] {
  const groups = new Map<string, ProductOptionGroup>();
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
