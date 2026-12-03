import type { CsvRow } from "../common/csv.js";
import { type Checked, pick } from "../common/import.js";
import { choiceCell, dateCell, dealKey, priceCell, quantityCell, textCell, unitCell } from "../common/import-cells.js";
import type { User } from "../generated/prisma/client.js";
import { checkTraderCells, type KnownTrader } from "../traders/trader-resolve.js";

const TRADER = ["trader_name", "trader_email", "trader_phone"] as const;

export const ORDER_COLUMNS = ["direction", "date", "product", "quantity", "unit", "unit_price", ...TRADER, "status", "notes"] as const;
export const ORDER_REQUIRED = ["direction", "date", "product", "quantity", "unit", "unit_price", "trader_name", "trader_email"] as const;

export const REQUEST_COLUMNS = [
  "direction",
  "date",
  "product",
  "quantity",
  "unit",
  "unit_price",
  ...TRADER,
  "status",
  "reject_reason",
  "notes",
] as const;
export const REQUEST_REQUIRED = ORDER_REQUIRED;

/** Orders: to_fill (you sold) / placed (you bought). Requests: selling / buying. Both map to the same two sides. */
const ORDER_DIRECTIONS = ["to_fill", "placed"] as const;
const REQUEST_DIRECTIONS = ["selling", "buying"] as const;
const ORDER_STATUSES = ["delivered", "cancelled"] as const;
const REQUEST_STATUSES = ["accepted", "rejected", "withdrawn", "cancelled"] as const;

export type HistoryKind = "orders" | "requests";
export type Side = "SELL" | "BUY";
export type RequestStatus = "ACCEPTED" | "REJECTED" | "WITHDRAWN" | "CANCELLED";

export interface HistoryImportValue {
  side: Side;
  date: string;
  product: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  trader: { name: string; email: string; phone: string | null };
  /** The request's status. */
  status: RequestStatus;
  /** Selling side, accepted: the order's status. */
  orderStatus: "DELIVERED" | "CANCELLED" | null;
  rejectReason: string | null;
  notes: string | null;
}

/** Existing deal keys (see dealKey) of the uploader, per side. */
export interface ExistingDeals {
  SELL: Set<string>;
  BUY: Set<string>;
}

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Validates an Orders or My requests upload. Rows are past deals with someone, identified by email: they're saved as
 * read-only history only the uploader sees. Same trader, product, date, quantity and price as a deal already recorded
 * (or earlier in the file) is rejected.
 */
export function checkHistoryRows(
  kind: HistoryKind,
  rows: CsvRow[],
  owner: Pick<User, "email" | "role">,
  known: Map<string, KnownTrader>,
  existing: ExistingDeals,
): Checked<HistoryImportValue>[] {
  const columns = kind === "orders" ? ORDER_COLUMNS : REQUEST_COLUMNS;
  const seen = new Map<string, number>();
  const inFile = new Map<string, number>();
  const isBuyer = owner.role === "BUYER";

  return rows.map((row) => {
    const values = pick(row, columns);
    const reasons: string[] = [];

    const direction =
      kind === "orders"
        ? choiceCell(values.direction, "Direction", ORDER_DIRECTIONS, reasons)
        : choiceCell(values.direction, "Direction", REQUEST_DIRECTIONS, reasons);
    const side: Side | null = direction ? (direction === "to_fill" || direction === "selling" ? "SELL" : "BUY") : null;
    const date = dateCell(values.date, "Date", reasons);
    if (date && date > today()) reasons.push("Date can't be in the future: uploads are for past deals.");
    const product = textCell(values.product, "Product", 100, reasons, true);
    const quantity = quantityCell(values.quantity, reasons);
    const unit = unitCell(values.unit, reasons);
    const unitPrice = priceCell(values.unit_price, reasons);
    const trader = checkTraderCells(values, owner, known, seen, row.line);
    reasons.push(...trader.reasons);
    const notes = textCell(values.notes, "Notes", 500, reasons);

    let status: RequestStatus | null = null;
    let orderStatus: HistoryImportValue["orderStatus"] = null;
    let rejectReason: string | null = null;
    if (kind === "orders") {
      const s = choiceCell(values.status, "Status", ORDER_STATUSES, reasons, "delivered");
      if (s) {
        // A placed order is an accepted request on someone's stock; cancelled ones are kept as cancelled requests.
        status = s === "cancelled" && side === "BUY" ? "CANCELLED" : "ACCEPTED";
        orderStatus = side === "SELL" ? (s === "cancelled" ? "CANCELLED" : "DELIVERED") : null;
      }
    } else {
      const s = choiceCell(values.status, "Status", REQUEST_STATUSES, reasons);
      if (s) {
        status = s.toUpperCase() as RequestStatus;
        orderStatus = side === "SELL" && status === "ACCEPTED" ? "DELIVERED" : null;
      }
      rejectReason = textCell(values.reject_reason, "Reject reason", 500, reasons);
      if (rejectReason && status && status !== "REJECTED") reasons.push("Reject reason only goes with status rejected.");
    }

    if (!reasons.length) {
      const key = dealKey(trader.email, product!, date!, quantity!, unitPrice!);
      if (existing[side!].has(key)) reasons.push("Already recorded (same trader, product, date, quantity and price).");
      else if (inFile.has(`${side}|${key}`)) reasons.push(`Same as row ${inFile.get(`${side}|${key}`)}.`);
      else inFile.set(`${side}|${key}`, row.line);
    }
    if (reasons.length) return { line: row.line, values, ok: false, reasons };

    const out: string[] = [trader.note!];
    out.push(whereItShows(side!, status!, orderStatus, isBuyer));
    if (unit !== values.unit) out.push(`Unit '${values.unit}' read as '${unit}'.`);
    if (kind === "orders" && !values.status) out.push("Status defaulted to delivered.");

    return {
      line: row.line,
      values,
      ok: true,
      notes: out,
      value: {
        side: side!,
        date: date!,
        product: product!,
        quantity: quantity!,
        unit: unit!,
        unitPrice: unitPrice!,
        trader: { name: values.trader_name.trim(), email: trader.email, phone: values.trader_phone || null },
        status: status!,
        orderStatus,
        rejectReason,
        notes,
      },
    };
  });
}

function whereItShows(side: Side, status: RequestStatus, orderStatus: HistoryImportValue["orderStatus"], isBuyer: boolean): string {
  if (side === "SELL") {
    return orderStatus
      ? `Shows under Orders › To fill (${orderStatus.toLowerCase()}) and My requests › Selling (accepted).`
      : `Shows under My requests › Selling (${status.toLowerCase()}).`;
  }
  if (status === "ACCEPTED" && !isBuyer) return "Shows under Orders › Placed by me and My requests › Buying (accepted).";
  return `Shows under My requests › Buying (${status.toLowerCase()}).`;
}

