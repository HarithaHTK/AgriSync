// Mirrors docs/openapi.yaml — the backend owns all values and wording.
export interface Detail {
  label: string;
  value: string;
}

export interface ServiceHealth {
  id: string;
  name: string;
  status: string;
  label: string;
  latency: string;
  error: string | null;
  details: Detail[];
}

export interface HealthReport {
  status: string;
  label: string;
  message: string;
  checkedAt: string;
  services: ServiceHealth[];
}

export type Role = "ADMIN" | "BUYER" | "SELLER";

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  createdAt: string;
}

export interface AuthResponse {
  user: User;
  /** "/admin" for admins, "/dashboard" otherwise; decided by the backend. */
  redirectTo: string;
}

export const fullName = (u: Pick<User, "firstName" | "lastName">) => `${u.firstName} ${u.lastName}`.trim();

export const ROLE_LABELS: Record<Role, string> = { ADMIN: "Admin", BUYER: "Buyer", SELLER: "Seller" };

export type ConsumptionPeriod = "DAILY" | "WEEKLY" | "MONTHLY";

/** A consumption table row. ENTERED rows were added by the user; CALCULATED rows are system rollups. */
export interface ConsumptionRow {
  id: string | null;
  productId: string | null;
  source: "ENTERED" | "CALCULATED";
  period: ConsumptionPeriod;
  periodStart: string; // YYYY-MM-DD
  periodEnd: string; // YYYY-MM-DD, inclusive
  product: string;
  /** The product's current category; null when uncategorized (or mixed, for calculated rows). */
  category: string | null;
  unit: string;
  quantity: number;
  amountSpent: number; // LKR
}

export const CONSUMPTION_PERIODS: ConsumptionPeriod[] = ["DAILY", "WEEKLY", "MONTHLY"];
export const PERIOD_LABELS: Record<ConsumptionPeriod, string> = { DAILY: "Daily", WEEKLY: "Weekly", MONTHLY: "Monthly" };
export const CONSUMPTION_UNITS = ["kg", "g", "L", "ml", "units", "packs"] as const;

const lkr = new Intl.NumberFormat("en-LK", { style: "currency", currency: "LKR", minimumFractionDigits: 2 });
/** Amount spent = quantity × unit price, rounded to cents (null until both are entered). */
export function calcSpent(quantity: number | null, unitPrice: number | null): number | null {
  if (quantity === null || unitPrice === null) return null;
  return Math.round(quantity * unitPrice * 100) / 100;
}

/** Formats an LKR amount, e.g. "Rs. 1,250.00". */
export const formatLkr = (n: number) => lkr.format(n).replace(/^LKR\s?/, "Rs. ");

export interface ProductCategory {
  id: string;
  name: string;
  productCount: number;
  createdAt: string;
}

/** A user's own product; `unit` is the default unit when recording consumption. */
export interface Product {
  id: string;
  name: string;
  unit: string;
  description: string | null;
  category: Pick<ProductCategory, "id" | "name"> | null;
  createdAt: string;
}

/** A product's unit price on one day. CONSUMPTION follows that day's daily consumption; MANUAL was set by the user. */
export interface ProductPrice {
  id: string;
  productId: string;
  product: string;
  /** The product's current category; null when uncategorized. */
  category: string | null;
  date: string; // YYYY-MM-DD
  unit: string;
  unitPrice: number; // LKR per unit
  source: "CONSUMPTION" | "MANUAL";
  updatedAt: string;
}

/** One CSV row after server-side validation. `messages`: reasons when REJECTED, notes when ACCEPTED. */
export interface ImportRow {
  line: number;
  values: Record<string, string>;
  status: "ACCEPTED" | "REJECTED";
  messages: string[];
}

export interface ImportPreview {
  columns: string[];
  rows: ImportRow[];
  acceptedCount: number;
  rejectedCount: number;
  warnings: string[];
}

export interface ImportResult {
  imported: number;
  skipped: number;
  createdCategories?: string[];
  createdProducts?: string[];
  /** Existing entries replaced, e.g. a product's price on a day. */
  replaced?: number;
}

/** NestJS error body; validation errors return an array of messages. */
export interface ApiError {
  message: string | string[];
  error?: string;
  statusCode: number;
}
