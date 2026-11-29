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

/** First and last day (YYYY-MM-DD) of the period containing `iso`. */
export function periodRange(period: ConsumptionPeriod, iso: string): { start: string; end: string } {
  const start = normalizedStart(period, iso);
  if (period === "DAILY") return { start, end: start };
  const d = fromIsoDate(start);
  const end = period === "WEEKLY" ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + 6) : new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return { start, end: toIsoDate(end) };
}

/** "Wed, 2 Dec" (or with the year). */
export const formatDue = (iso: string, withYear = false) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  });
