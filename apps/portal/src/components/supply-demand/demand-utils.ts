import type { ConsumptionPeriod, DemandStatus, SupplyStatus } from "@/lib/types";
import { fromIsoDate, normalizedStart, toIsoDate } from "../consumption/period-dates";

export const STATUS_LABELS: Record<DemandStatus, string> = {
  PENDING: "Not supplied",
  PARTIAL: "Partly supplied",
  FULFILLED: "Fulfilled",
  OVER: "Over-supplied",
};
export const STATUS_SEVERITY: Record<DemandStatus, "secondary" | "warning" | "success" | "danger"> = {
  PENDING: "secondary",
  PARTIAL: "warning",
  FULFILLED: "success",
  OVER: "danger",
};

export const SUPPLY_STATUSES: SupplyStatus[] = ["PENDING", "AGREED", "SUPPLIED", "CANCELLED"];
export const SUPPLY_STATUS_LABELS: Record<SupplyStatus, string> = {
  PENDING: "Pending",
  AGREED: "Agreed",
  SUPPLIED: "Supplied",
  CANCELLED: "Cancelled",
};
export const SUPPLY_STATUS_SEVERITY: Record<SupplyStatus, "secondary" | "info" | "success" | "danger"> = {
  PENDING: "secondary",
  AGREED: "info",
  SUPPLIED: "success",
  CANCELLED: "danger",
};

/** Quantities have up to 3 decimals; compare as whole thousandths to avoid float error. */
export const milli = (n: number) => Math.round(n * 1000);

/** Same rule as the backend: nothing, some, exactly, or more than needed. */
export function statusOf(quantity: number, supplied: number): DemandStatus {
  const [q, s] = [milli(quantity), milli(supplied)];
  if (s === 0) return "PENDING";
  if (s < q) return "PARTIAL";
  return s === q ? "FULFILLED" : "OVER";
}

/** What's still to be supplied (never below 0). */
export const remainingOf = (quantity: number, supplied: number) => Math.max(0, milli(quantity) - milli(supplied)) / 1000;

/** "1,250.5" */
export const formatQty = (n: number) => n.toLocaleString("en-GB", { maximumFractionDigits: 3 });

/**
 * First and last day (YYYY-MM-DD) of a demand's period. Weekly demands are any 7 days starting on `iso`;
 * daily and monthly ones are the day and the month containing `iso`.
 */
export function periodRange(period: ConsumptionPeriod, iso: string): { start: string; end: string } {
  const start = period === "WEEKLY" ? iso : normalizedStart(period, iso);
  if (period === "DAILY") return { start, end: start };
  const d = fromIsoDate(start);
  const end = period === "WEEKLY" ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + 6) : new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return { start, end: toIsoDate(end) };
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * "Wed, 2 Dec" (or "Wed, 2 Dec 2026"). Built by hand rather than with toLocaleDateString, whose punctuation
 * differs between Node and browsers and would break hydration of server-rendered pages.
 */
export function formatDue(iso: string, withYear = false): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const base = `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  return withYear ? `${base} ${d.getUTCFullYear()}` : base;
}

/** "7 days: Wed, 2 Dec – Tue, 8 Dec 2026" for a weekly demand starting on `iso`. */
export function weekRangeHint(iso: string): string {
  const { end } = periodRange("WEEKLY", iso);
  return `7 days: ${formatDue(iso)} – ${formatDue(end, true)}`;
}
