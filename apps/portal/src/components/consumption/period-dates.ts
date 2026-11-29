import type { ConsumptionPeriod, ConsumptionRow } from "@/lib/types";

/** "YYYY-MM-DD" → local Date at midnight (what the Calendar picker works with). */
export const fromIsoDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/** Local calendar date → "YYYY-MM-DD" (the picker works in local time). */
export const toIsoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function mondayOf(d: Date): Date {
  const m = new Date(d);
  m.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return m;
}

export function periodHint(period: ConsumptionPeriod, d: Date | null): string {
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

/** Start of the period containing `iso` (the day, its week's Monday, or the 1st), like the backend normalizes. */
export function normalizedStart(period: ConsumptionPeriod, iso: string): string {
  if (period === "MONTHLY") return `${iso.slice(0, 7)}-01`;
  if (period === "WEEKLY") return toIsoDate(mondayOf(fromIsoDate(iso)));
  return iso;
}

const utcDate = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });

/** "29 Nov 2026" · "23–29 Nov 2026" · "Nov 2026". */
export function formatPeriod(row: Pick<ConsumptionRow, "period" | "periodStart" | "periodEnd">): string {
  if (row.period === "MONTHLY") return utcDate(row.periodStart, { month: "short", year: "numeric" });
  const end = utcDate(row.periodEnd, { day: "numeric", month: "short", year: "numeric" });
  if (row.period === "DAILY") return end;
  const sameMonth = row.periodStart.slice(0, 7) === row.periodEnd.slice(0, 7);
  const sameYear = row.periodStart.slice(0, 4) === row.periodEnd.slice(0, 4);
  const start = utcDate(row.periodStart, sameMonth ? { day: "numeric" } : { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
  return `${start}–${end}`;
}
