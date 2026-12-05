import type { StockLot, StockLotState, StockQuality } from "@/lib/types";
import { formatDue, formatQty } from "../supply-demand/demand-utils";

/** Tabs on My stocks, kept in `?tab=`. Lives here (not in the client component) so the server page can read it. */
export const STOCK_TABS = ["allocate", "released", "in-stock", "extra", "incoming", "waste", "market"] as const;
export type StockTab = (typeof STOCK_TABS)[number];

/** The `?tab=` value as a tab, or the first tab (Allocate). */
export const stockTabOf = (raw: string | string[] | undefined): StockTab =>
  (STOCK_TABS as readonly string[]).includes(raw as string) ? (raw as StockTab) : "allocate";

/** Tabs on a seller's My stocks, kept in `?tab=`. */
export const SELLER_STOCK_TABS = ["in-stock", "incoming", "outgoing", "released", "waste", "market"] as const;
export type SellerStockTab = (typeof SELLER_STOCK_TABS)[number];

/** The `?tab=` value as a seller stock tab, or the first tab (In stock). */
export const sellerStockTabOf = (raw: string | string[] | undefined): SellerStockTab =>
  (SELLER_STOCK_TABS as readonly string[]).includes(raw as string) ? (raw as SellerStockTab) : "in-stock";

export const QUALITIES: StockQuality[] = ["EXCELLENT", "GOOD", "FAIR", "POOR"];
export const QUALITY_LABELS: Record<StockQuality, string> = { EXCELLENT: "Excellent", GOOD: "Good", FAIR: "Fair", POOR: "Poor" };
export const QUALITY_SEVERITY: Record<StockQuality, "success" | "info" | "warning" | "danger"> = {
  EXCELLENT: "success",
  GOOD: "info",
  FAIR: "warning",
  POOR: "danger",
};

export const STATE_LABELS: Record<StockLotState, string> = {
  AWAITING_INSPECTION: "Awaiting inspection",
  FRESH: "Good",
  EXPIRING: "Use soon",
  EXTRA: "Extra · sell",
  EXPIRED: "Past best-before",
  DEPLETED: "Used up",
};
export const STATE_SEVERITY: Record<StockLotState, "secondary" | "success" | "warning" | "danger" | "info"> = {
  AWAITING_INSPECTION: "secondary",
  FRESH: "success",
  EXPIRING: "warning",
  EXTRA: "info",
  EXPIRED: "danger",
  DEPLETED: "info",
};

/** How long a lot stays good after the needed day: "last good day", "1 day to spare", "5 days to spare". */
export function spareLabel(days: number | null): string {
  if (days === null) return "";
  if (days <= 0) return "last good day";
  return `${days} day${days === 1 ? "" : "s"} to spare`;
}

/** "in 3 days", "today", "2 days ago". */
export function daysLeftLabel(days: number | null): string {
  if (days === null) return "";
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days > 0) return `in ${days} days`;
  return days === -1 ? "yesterday" : `${-days} days ago`;
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Opens a printable label for a lot: the code in large type with the product, quantity and dates. */
export function printLotLabel(lot: StockLot) {
  const w = window.open("", "_blank", "width=480,height=360");
  if (!w) return;
  const rows = [
    ["Product", lot.product + (lot.category ? ` · ${lot.category}` : "")],
    ["Quantity", `${formatQty(lot.quantity)} ${lot.unit}`],
    ["Stocked", formatDue(lot.stockedAt, true)],
    ["Best before", lot.bestBefore ? formatDue(lot.bestBefore, true) : "Awaiting inspection"],
    ["Supplier", lot.supplierName],
  ];
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(lot.code)}</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 24px; color: #000; background: #fff; }
  .label { border: 2px solid #000; border-radius: 8px; padding: 16px 20px; max-width: 380px; }
  .code { font: 700 28px/1.2 ui-monospace, Menlo, monospace; letter-spacing: 1px; margin: 0 0 12px; }
  table { border-collapse: collapse; font-size: 14px; } td { padding: 2px 12px 2px 0; } td:first-child { color: #555; }
</style></head><body><div class="label"><p class="code">${escapeHtml(lot.code)}</p><table>
${rows.map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`).join("")}
</table></div><script>window.onload = () => { window.print(); };</script></body></html>`);
  w.document.close();
}
