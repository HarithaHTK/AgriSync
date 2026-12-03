import { type ExportColumn, exportData, type ExportFormat, fileDate, generatedAt } from "./export";
import { CONSUMPTION_UNITS, type ImportResult, type OfferRequest, type ProduceOffer, type SellerOrder, type SupplyRequest, type Trader } from "./types";

/**
 * Upload templates and download columns for My stocks, Orders, My requests and Traders. Each download's CSV uses the
 * upload template's columns (plus a few read-only extras at the end, which uploads ignore), so a downloaded CSV can be
 * uploaded again; deals already recorded are rejected rather than duplicated.
 */

export const UNITS = CONSUMPTION_UNITS.join(", ");

export function importSummary(r: ImportResult, noun: string, plural = `${noun}s`) {
  const parts = [`Imported ${r.imported} ${r.imported === 1 ? noun : plural}`];
  if (r.skipped) parts.push(`skipped ${r.skipped} rejected row${r.skipped === 1 ? "" : "s"}`);
  return parts.join(", ") + ".";
}

const name = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`.trim();
const lower = (s: string) => s.toLowerCase();

// ---- My stocks ----

export const STOCK_TEMPLATE = [
  ["product", "category", "quantity", "unit", "unit_price", "available_from", "available_until", "location", "notes", "status"],
  ["Carrot", "Vegetables", "250", "kg", "180", "2026-10-01", "2026-10-31", "Nuwara Eliya", "Grade A", "closed"],
  ["Leeks", "Vegetables", "120", "kg", "140.50", "2026-11-15", "", "Nuwara Eliya", "", "draft"],
];

const STOCK_COLUMNS: ExportColumn<ProduceOffer>[] = [
  { header: "Product", csvHeader: "product", value: (o) => o.product, width: 22 },
  { header: "Category", csvHeader: "category", value: (o) => o.category, width: 16 },
  { header: "Quantity", csvHeader: "quantity", value: (o) => o.quantity, type: "number" },
  { header: "Unit", csvHeader: "unit", value: (o) => o.unit, width: 8 },
  { header: "Unit price", csvHeader: "unit_price", value: (o) => o.unitPrice, type: "money", width: 14 },
  { header: "Available from", csvHeader: "available_from", value: (o) => o.availableFrom, width: 14 },
  { header: "Available until", csvHeader: "available_until", value: (o) => o.availableUntil, width: 14 },
  { header: "Location", csvHeader: "location", value: (o) => o.location, width: 16 },
  { header: "Notes", csvHeader: "notes", value: (o) => o.notes, width: 24 },
  { header: "Status", csvHeader: "status", value: (o) => lower(o.status), width: 10 },
  { header: "Taken", csvHeader: "taken", value: (o) => o.taken, type: "number" },
  { header: "Available", csvHeader: "available", value: (o) => o.available, type: "number" },
  { header: "Value", csvHeader: "value", value: (o) => Math.round(o.quantity * o.unitPrice * 100) / 100, type: "money", width: 16 },
];

export const exportStocks = (format: ExportFormat, rows: ProduceOffer[], subtitle: string[] = []) =>
  exportData(format, {
    filename: `agrisync-my-stocks-${fileDate()}`,
    title: "My stocks",
    subtitle: [`${rows.length} entries`, ...subtitle, generatedAt()],
    sheetName: "My stocks",
    columns: STOCK_COLUMNS,
    rows,
    totals: ["value"],
  });

// ---- Orders and requests: one row shape for both sides ----

export interface DealRow {
  direction: string;
  date: string;
  product: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  trader: { firstName: string; lastName: string; email: string };
  status: string;
  rejectReason: string | null;
  notes: string | null;
  imported: boolean;
}

const TRADER_HEADERS = ["trader_name", "trader_email", "trader_phone"];
export const ORDER_TEMPLATE = [
  ["direction", "date", "product", "quantity", "unit", "unit_price", ...TRADER_HEADERS, "status", "notes"],
  ["to_fill", "2026-09-10", "Carrot", "40", "kg", "180", "Kamal Stores", "kamal@example.com", "0771234567", "delivered", ""],
  ["placed", "2026-09-01", "Carrot", "100", "kg", "120", "Nimal Perera", "nimal@example.com", "", "delivered", "For my stock"],
];
export const REQUEST_TEMPLATE = [
  ["direction", "date", "product", "quantity", "unit", "unit_price", ...TRADER_HEADERS, "status", "reject_reason", "notes"],
  ["selling", "2026-08-03", "Beans", "7", "kg", "310", "Kamal Stores", "kamal@example.com", "", "accepted", "", ""],
  ["buying", "2026-08-02", "Beans", "5", "kg", "280", "Nimal Perera", "nimal@example.com", "", "rejected", "Too pricey", ""],
];

function dealColumns(withReason: boolean): ExportColumn<DealRow>[] {
  return [
    { header: "Direction", csvHeader: "direction", value: (d) => d.direction, width: 10 },
    { header: "Date", csvHeader: "date", value: (d) => d.date, width: 12 },
    { header: "Product", csvHeader: "product", value: (d) => d.product, width: 20 },
    { header: "Quantity", csvHeader: "quantity", value: (d) => d.quantity, type: "number" },
    { header: "Unit", csvHeader: "unit", value: (d) => d.unit, width: 8 },
    { header: "Unit price", csvHeader: "unit_price", value: (d) => d.unitPrice, type: "money", width: 14 },
    { header: "Trader", csvHeader: "trader_name", value: (d) => name(d.trader), width: 20 },
    { header: "Trader email", csvHeader: "trader_email", value: (d) => d.trader.email, width: 26 },
    { header: "Trader phone", csvHeader: "trader_phone", value: () => "", width: 14 },
    { header: "Status", csvHeader: "status", value: (d) => d.status, width: 12 },
    ...(withReason ? [{ header: "Reject reason", csvHeader: "reject_reason", value: (d: DealRow) => d.rejectReason, width: 20 }] : []),
    { header: "Notes", csvHeader: "notes", value: (d) => d.notes, width: 24 },
    { header: "Total", csvHeader: "total", value: (d) => Math.round(d.quantity * d.unitPrice * 100) / 100, type: "money", width: 16 },
    { header: "Uploaded", csvHeader: "uploaded", value: (d) => (d.imported ? "yes" : "") },
  ];
}

/** Orders to fill (you sell). Live orders that are still open export as their current status. */
export const toFillRow = (o: SellerOrder): DealRow => ({
  direction: "to_fill",
  date: o.date,
  product: o.product,
  quantity: o.quantity,
  unit: o.unit,
  unitPrice: o.unitPrice,
  trader: o.buyer,
  status: lower(o.status),
  rejectReason: null,
  notes: o.notes,
  imported: o.imported,
});

/** Orders placed / buying requests (you buy). */
export const buyingRow =
  (direction: "placed" | "buying") =>
  (r: OfferRequest): DealRow => ({
    direction,
    date: r.date,
    product: r.product,
    quantity: r.quantity,
    unit: r.unit,
    unitPrice: r.unitPrice,
    trader: r.poster,
    status: direction === "placed" ? "delivered" : lower(r.status),
    rejectReason: r.rejectReason,
    notes: r.notes,
    imported: r.imported,
  });

/** Selling requests (you offered to supply). */
export const sellingRow = (r: SupplyRequest): DealRow => ({
  direction: "selling",
  date: r.date,
  product: r.product,
  quantity: r.quantity,
  unit: r.unit,
  unitPrice: r.unitPrice,
  trader: r.buyer,
  status: lower(r.status),
  rejectReason: r.rejectReason,
  notes: r.notes,
  imported: r.imported,
});

export const exportDeals = (format: ExportFormat, kind: "orders" | "requests", title: string, rows: DealRow[], subtitle: string[] = []) =>
  exportData(format, {
    filename: `agrisync-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${fileDate()}`,
    title,
    subtitle: [`${rows.length} ${kind}`, ...subtitle, generatedAt()],
    sheetName: title.slice(0, 31),
    columns: dealColumns(kind === "requests"),
    rows,
    totals: ["total"],
  });

// ---- Traders ----

export const TRADER_TEMPLATE = [
  ["name", "email", "phone", "location", "products", "notes"],
  ["Nimal Perera", "nimal@example.com", "0771234567", "Nuwara Eliya", "Carrots, leeks", ""],
  ["Kamal Stores", "kamal@example.com", "", "Colombo", "", "Pays weekly"],
];

export const TAB_LABEL: Record<Trader["tab"], string> = {
  BUYER: "Buyer",
  SELLER: "Seller",
  SUPPLIER: "Supplier",
  NOT_ON_AGRISYNC: "Not on AgriSync",
};

const TRADER_COLUMNS: ExportColumn<Trader>[] = [
  { header: "Name", csvHeader: "name", value: (t) => t.name, width: 22 },
  { header: "Email", csvHeader: "email", value: (t) => t.email, width: 28 },
  { header: "Phone", csvHeader: "phone", value: (t) => t.phone, width: 14 },
  { header: "Location", csvHeader: "location", value: (t) => t.location, width: 16 },
  { header: "Products", csvHeader: "products", value: (t) => t.products, width: 22 },
  { header: "Notes", csvHeader: "notes", value: (t) => t.notes, width: 24 },
  { header: "On AgriSync as", csvHeader: "on_agrisync", value: (t) => TAB_LABEL[t.tab], width: 16 },
  { header: "Deals", csvHeader: "deals", value: (t) => t.deals, type: "number" },
  { header: "Last deal", csvHeader: "last_deal", value: (t) => t.lastDealDate, width: 12 },
];

export const exportTraders = (format: ExportFormat, rows: Trader[], subtitle: string[] = []) =>
  exportData(format, {
    filename: `agrisync-traders-${fileDate()}`,
    title: "Traders",
    subtitle: [`${rows.length} traders`, ...subtitle, generatedAt()],
    sheetName: "Traders",
    columns: TRADER_COLUMNS,
    rows,
  });
