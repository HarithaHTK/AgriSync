/**
 * Pure date + rollup helpers for consumption records. Dates are "YYYY-MM-DD" strings handled in UTC;
 * weeks are ISO weeks (Monday → Sunday).
 *
 * Rollups only go upward: a complete week of daily records becomes a weekly row, a complete month
 * becomes a monthly row. Entered weekly/monthly figures are never split into smaller periods.
 */

export type Period = "DAILY" | "WEEKLY" | "MONTHLY";

export interface EntryLike {
  id: string;
  period: Period;
  periodStart: string; // normalized YYYY-MM-DD
  productId: string | null;
  product: string;
  category: string | null;
  unit: string;
  quantity: number;
  amountSpent: number;
}

export interface Row {
  id: string | null;
  productId: string | null;
  source: "ENTERED" | "CALCULATED";
  period: Period;
  periodStart: string;
  periodEnd: string;
  product: string;
  category: string | null;
  unit: string;
  quantity: number;
  amountSpent: number;
}

const DAY_MS = 86_400_000;

export const toDate = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
export const toIso = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) => toIso(new Date(toDate(iso).getTime() + n * DAY_MS));

/** Monday of the ISO week containing `iso`. */
export function weekStart(iso: string): string {
  const dow = (toDate(iso).getUTCDay() + 6) % 7; // Mon=0 … Sun=6
  return addDays(iso, -dow);
}

export const monthStart = (iso: string) => `${iso.slice(0, 7)}-01`;

export function monthEnd(iso: string): string {
  const d = toDate(monthStart(iso));
  return toIso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
}

export function normalizeStart(period: Period, iso: string): string {
  if (period === "WEEKLY") return weekStart(iso);
  if (period === "MONTHLY") return monthStart(iso);
  return iso;
}

/**
 * Validates a YYYY-MM-DD date for a period: returns the normalized period start, or an error message for
 * impossible dates and periods that start in the future. Shared by create, edit and CSV import.
 */
export function checkPeriodDate(period: Period, date: string, today = toIso(new Date())): { start: string } | { error: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(toDate(date).getTime()) || toIso(toDate(date)) !== date) {
    return { error: "Choose a valid date." };
  }
  const start = normalizeStart(period, date);
  if (start > today) return { error: "You can't record consumption for a future period." };
  return { start };
}

export function periodEnd(period: Period, start: string): string {
  if (period === "WEEKLY") return addDays(start, 6);
  if (period === "MONTHLY") return monthEnd(start);
  return start;
}

const round = (n: number, dp: number) => Math.round(n * 10 ** dp) / 10 ** dp;

/** Sums entries per (product, unit) into calculated rows for one period. */
function aggregate(period: Period, start: string, entries: EntryLike[]): Row[] {
  const groups = new Map<string, Row>();
  for (const e of entries) {
    const key = `${e.product.toLowerCase()}\u0000${e.unit}`;
    const existing = groups.get(key);
    // productId / category only carry over when every entry in the group agrees.
    if (existing) {
      if (existing.productId !== e.productId) existing.productId = null;
      if (existing.category !== e.category) existing.category = null;
    }
    const row = existing ?? {
      id: null,
      productId: e.productId,
      source: "CALCULATED" as const,
      period,
      periodStart: start,
      periodEnd: periodEnd(period, start),
      product: e.product,
      category: e.category,
      unit: e.unit,
      quantity: 0,
      amountSpent: 0,
    };
    row.quantity = round(row.quantity + e.quantity, 3);
    row.amountSpent = round(row.amountSpent + e.amountSpent, 2);
    groups.set(key, row);
  }
  return [...groups.values()];
}

function groupBy<T>(items: T[], key: (t: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    map.set(k, [...(map.get(k) ?? []), item]);
  }
  return map;
}

/** Weeks where every one of the 7 days has at least one daily record → one row per product/unit. */
export function calculatedWeeks(daily: EntryLike[]): Row[] {
  const rows: Row[] = [];
  for (const [start, entries] of groupBy(daily, (e) => weekStart(e.periodStart))) {
    if (new Set(entries.map((e) => e.periodStart)).size === 7) rows.push(...aggregate("WEEKLY", start, entries));
  }
  return rows;
}

/**
 * Calendar months where every day is covered by a daily record, or by an entered weekly record whose
 * whole week lies inside the month. Weeks with daily records use those (an entered weekly record for
 * the same week is ignored for the month), so nothing is counted twice.
 */
export function calculatedMonths(daily: EntryLike[], weekly: EntryLike[]): Row[] {
  const dailyByMonth = groupBy(daily, (e) => monthStart(e.periodStart));
  const insideWeekly = weekly.filter((w) => monthStart(w.periodStart) === monthStart(addDays(w.periodStart, 6)));
  const weeklyByMonth = groupBy(insideWeekly, (w) => monthStart(w.periodStart));

  const rows: Row[] = [];
  for (const month of new Set([...dailyByMonth.keys(), ...weeklyByMonth.keys()])) {
    const days = dailyByMonth.get(month) ?? [];
    const dailyDays = new Set(days.map((e) => e.periodStart));
    const dailyWeeks = new Set(days.map((e) => weekStart(e.periodStart)));
    // Entered weeks only count where the week has no daily records.
    const weeks = (weeklyByMonth.get(month) ?? []).filter((w) => !dailyWeeks.has(w.periodStart));
    const weekDays = new Set(weeks.flatMap((w) => Array.from({ length: 7 }, (_, i) => addDays(w.periodStart, i))));

    let complete = true;
    for (let d = month, end = monthEnd(month); d <= end; d = addDays(d, 1)) {
      if (!dailyDays.has(d) && !weekDays.has(d)) {
        complete = false;
        break;
      }
    }
    if (complete) rows.push(...aggregate("MONTHLY", month, [...days, ...weeks]));
  }
  return rows;
}

export function toEnteredRow(e: EntryLike): Row {
  return {
    id: e.id,
    productId: e.productId,
    source: "ENTERED",
    period: e.period,
    periodStart: e.periodStart,
    periodEnd: periodEnd(e.period, e.periodStart),
    product: e.product,
    category: e.category,
    unit: e.unit,
    quantity: e.quantity,
    amountSpent: e.amountSpent,
  };
}

/** Newest period first; within a period by product, entered before calculated. */
export function sortRows(rows: Row[]): Row[] {
  return rows.sort(
    (a, b) =>
      b.periodStart.localeCompare(a.periodStart) ||
      a.product.localeCompare(b.product) ||
      a.source.localeCompare(b.source),
  );
}
