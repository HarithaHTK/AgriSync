import type { ProductPrice } from "@/lib/types";

/**
 * Weekly / monthly price rollups worked out from the daily price log. Weeks are Monday → Sunday (like
 * consumption). Each product + unit gets the average of its daily prices in the period (every logged day counts
 * once), plus the lowest and highest, and is compared with that product's previous period that has prices.
 */

export type RollupPeriod = "WEEKLY" | "MONTHLY";

export interface PeriodPriceLine {
  key: string;
  productId: string;
  product: string;
  category: string | null;
  unit: string;
  /** Average of the daily prices, rounded to cents. */
  average: number;
  min: number;
  max: number;
  /** How many days in the period have a price. */
  days: number;
  /** The product's average in its previous period with prices (same unit); undefined for its first period. */
  previous?: number;
}

export interface PeriodPriceGroup {
  key: string;
  period: RollupPeriod;
  periodStart: string; // YYYY-MM-DD
  periodEnd: string; // YYYY-MM-DD, inclusive
  lines: PeriodPriceLine[];
  /** Lines whose average went up / down against the previous period. */
  up: number;
  down: number;
}

const DAY_MS = 86_400_000;
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const round2 = (n: number) => Math.round(n * 100) / 100;

function periodBounds(period: RollupPeriod, date: string): [string, string] {
  if (period === "MONTHLY") {
    const d = utc(date);
    return [`${date.slice(0, 7)}-01`, iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)))];
  }
  const d = utc(date);
  const monday = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY_MS);
  return [iso(monday), iso(new Date(monday.getTime() + 6 * DAY_MS))];
}

/** Groups newest period first; lines sorted by product name. */
export function rollupPrices(prices: ProductPrice[], period: RollupPeriod): PeriodPriceGroup[] {
  // period start → product+unit → prices
  const buckets = new Map<string, { end: string; lines: Map<string, ProductPrice[]> }>();
  for (const p of prices) {
    const [start, end] = periodBounds(period, p.date);
    const bucket = buckets.get(start) ?? { end, lines: new Map() };
    const key = `${p.productId}:${p.unit}`;
    const list = bucket.lines.get(key);
    if (list) list.push(p);
    else bucket.lines.set(key, [p]);
    buckets.set(start, bucket);
  }

  const groups: PeriodPriceGroup[] = [...buckets.entries()].map(([start, { end, lines }]) => ({
    key: start,
    period,
    periodStart: start,
    periodEnd: end,
    up: 0,
    down: 0,
    lines: [...lines.entries()]
      .map(([key, list]) => {
        const values = list.map((p) => p.unitPrice);
        const latest = list.reduce((a, b) => (b.date > a.date ? b : a)); // current name/category
        return {
          key,
          productId: latest.productId,
          product: latest.product,
          category: latest.category,
          unit: latest.unit,
          average: round2(values.reduce((s, v) => s + v, 0) / values.length),
          min: Math.min(...values),
          max: Math.max(...values),
          days: list.length,
        } satisfies PeriodPriceLine;
      })
      .sort((a, b) => a.product.localeCompare(b.product)),
  }));

  // Oldest → newest, remembering each product's last average to compare against.
  groups.sort((a, b) => a.periodStart.localeCompare(b.periodStart));
  const last = new Map<string, number>();
  for (const g of groups) {
    for (const line of g.lines) {
      const prev = last.get(line.key);
      if (prev !== undefined) {
        line.previous = prev;
        if (line.average > prev) g.up++;
        if (line.average < prev) g.down++;
      }
      last.set(line.key, line.average);
    }
  }
  return groups.reverse();
}
