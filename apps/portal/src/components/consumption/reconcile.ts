import type { ConsumptionPeriod, ConsumptionRow } from "@/lib/types";

/**
 * calculated: only the system figure exists · entered: only the user's · confirmed: both, equal ·
 * adjusted: both, and the user's figure differs from the system's.
 */
export type LineStatus = "calculated" | "entered" | "confirmed" | "adjusted";

/** A period's status; "mixed" = some products still use system figures while others are the user's. */
export type GroupStatus = LineStatus | "mixed";

export interface Amount {
  quantity: number;
  unit: string;
  amountSpent: number;
}

/** One product within one period, pairing what the user entered with what the system calculated. */
export interface ProductLine {
  key: string;
  product: string;
  productId: string | null;
  category: string | null;
  /** The user's records for this product in this period (usually one). */
  entered: ConsumptionRow[];
  /** Sum of `entered`; null when there are none. Mixed units keep the first unit (and count as adjusted). */
  enteredTotal: Amount | null;
  calculated: ConsumptionRow | null;
  /** What counts: the user's figure when there is one, otherwise the system's. */
  effective: Amount;
  status: LineStatus;
}

/** One summary row: everything recorded or calculated for one period. */
export interface PeriodGroup {
  key: string;
  period: ConsumptionPeriod;
  periodStart: string;
  periodEnd: string;
  lines: ProductLine[];
  productCount: number;
  categories: string[];
  hasUncategorized: boolean;
  /** Sum of effective spend. */
  totalSpent: number;
  /** Sum of the system's calculated spend; null when nothing was calculated for this period. */
  systemTotal: number | null;
  status: GroupStatus;
  /** Calculated rows the user hasn't entered yet: what "Review & edit" and the add form pre-fill with. */
  calculatedOnly: ConsumptionRow[];
}

const round = (n: number, dp: number) => Math.round(n * 10 ** dp) / 10 ** dp;
const lineKey = (r: ConsumptionRow) => `${r.periodStart}:${r.product.toLowerCase()}`;

function sumEntered(rows: ConsumptionRow[]): Amount | null {
  if (!rows.length) return null;
  return rows.reduce<Amount>(
    (a, r) => ({
      quantity: round(a.quantity + r.quantity, 3),
      unit: a.unit,
      amountSpent: round(a.amountSpent + r.amountSpent, 2),
    }),
    { quantity: 0, unit: rows[0].unit, amountSpent: 0 },
  );
}

function sameAmount(entered: ConsumptionRow[], total: Amount, calc: ConsumptionRow): boolean {
  return (
    entered.every((r) => r.unit === calc.unit) &&
    Math.abs(total.quantity - calc.quantity) < 0.0005 &&
    Math.abs(total.amountSpent - calc.amountSpent) < 0.005
  );
}

/** Pairs entered and calculated rows per period and product, then groups them per period (newest first). */
export function reconcile(rows: ConsumptionRow[]): PeriodGroup[] {
  const byLine = new Map<string, { entered: ConsumptionRow[]; calculated: ConsumptionRow | null }>();
  for (const r of rows) {
    const k = lineKey(r);
    const slot = byLine.get(k) ?? { entered: [], calculated: null };
    if (r.source === "ENTERED") slot.entered.push(r);
    else slot.calculated = r;
    byLine.set(k, slot);
  }

  const groups = new Map<string, PeriodGroup>();
  for (const [key, { entered, calculated }] of byLine) {
    const base = entered[0] ?? calculated!;
    const enteredTotal = sumEntered(entered);
    const status: LineStatus = !enteredTotal
      ? "calculated"
      : !calculated
        ? "entered"
        : sameAmount(entered, enteredTotal, calculated)
          ? "confirmed"
          : "adjusted";
    const line: ProductLine = {
      key,
      product: base.product,
      productId: entered.find((r) => r.productId)?.productId ?? calculated?.productId ?? null,
      category: base.category ?? calculated?.category ?? null,
      entered,
      enteredTotal,
      calculated,
      effective: enteredTotal ?? { quantity: calculated!.quantity, unit: calculated!.unit, amountSpent: calculated!.amountSpent },
      status,
    };

    const g = groups.get(base.periodStart) ?? {
      key: base.periodStart,
      period: base.period,
      periodStart: base.periodStart,
      periodEnd: base.periodEnd,
      lines: [],
      productCount: 0,
      categories: [],
      hasUncategorized: false,
      totalSpent: 0,
      systemTotal: null,
      status: "entered" as GroupStatus,
      calculatedOnly: [],
    };
    g.lines.push(line);
    groups.set(base.periodStart, g);
  }

  return [...groups.values()]
    .map((g) => {
      const lines = g.lines.sort((a, b) => a.product.localeCompare(b.product));
      const calcLines = lines.filter((l) => l.calculated);
      const has = (st: LineStatus) => lines.some((l) => l.status === st);
      const status: GroupStatus = has("adjusted")
        ? "adjusted"
        : lines.every((l) => l.status === "calculated")
          ? "calculated"
          : !calcLines.length
            ? "entered"
            : has("calculated")
              ? "mixed" // some products still on system figures
              : "confirmed"; // every figure is the user's and agrees with the system wherever it has one
      return {
        ...g,
        lines,
        productCount: lines.length,
        categories: [...new Set(lines.flatMap((l) => (l.category ? [l.category] : [])))].sort(),
        hasUncategorized: lines.some((l) => !l.category),
        totalSpent: round(lines.reduce((s, l) => s + l.effective.amountSpent, 0), 2),
        systemTotal: calcLines.length ? round(calcLines.reduce((s, l) => s + l.calculated!.amountSpent, 0), 2) : null,
        status,
        calculatedOnly: lines.filter((l) => l.status === "calculated").map((l) => l.calculated!),
      };
    })
    .sort((a, b) => b.periodStart.localeCompare(a.periodStart));
}

/** Calculated-only rows per "PERIOD:periodStart", for pre-filling the add form. */
export function calculatedOnlyIndex(groups: PeriodGroup[]): Record<string, ConsumptionRow[]> {
  return Object.fromEntries(
    groups.filter((g) => g.calculatedOnly.length).map((g) => [`${g.period}:${g.periodStart}`, g.calculatedOnly]),
  );
}
