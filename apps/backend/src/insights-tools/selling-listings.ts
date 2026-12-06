import type { OfferRequestDto, ProduceOfferDto } from "../offers/dto/offer.dto.js";
import type { OrderDto } from "../orders/dto/order.dto.js";
import type { ProducePlanDto } from "../produce-plans/dto/produce-plan.dto.js";
import type { SupplyRequestDto } from "../supply-requests/dto/supply-request.dto.js";
import type { TradeRequestDto } from "../trade-requests/dto/trade-request.dto.js";
import { cut, filterAndLimit, shortName } from "./market-listings.js";

/** The user's own selling data (the Selling menu) compacted for AI: no ids, change history or nested requests. */

const OPEN_ORDER = new Set(["IN_PROGRESS", "READY"]);
const round = (n: number) => Math.round(n * 100) / 100;
const sum = <T>(rows: T[], f: (r: T) => number) => round(rows.reduce((n, r) => n + f(r), 0));
const countBy = <T>(rows: T[], f: (r: T) => string) =>
  rows.reduce<Record<string, number>>((acc, r) => ((acc[f(r)] = (acc[f(r)] ?? 0) + 1), acc), {});

// ---- Orders (list_my_orders) ----

export type OrderInput = Pick<
  OrderDto,
  | "source"
  | "buyerName"
  | "status"
  | "product"
  | "unit"
  | "quantity"
  | "unitPrice"
  | "date"
  | "portionDueDate"
  | "assigned"
  | "received"
  | "unassigned"
  | "revenue"
  | "cost"
  | "margin"
  | "costIncomplete"
  | "planRisk"
  | "pendingRequests"
  | "deliveredAt"
  | "notes"
>;

export function compactOrder(o: OrderInput) {
  return {
    product: o.product,
    unit: o.unit,
    quantity: o.quantity,
    unitPriceLkr: o.unitPrice,
    deliveryDate: o.date,
    status: o.status,
    for: o.buyerName,
    place: o.source === "MARKET" ? "market" : "off market",
    assigned: o.assigned,
    inHand: o.received,
    stillToSource: o.unassigned,
    revenueLkr: o.revenue,
    costLkr: o.cost,
    marginLkr: o.margin,
    costIncomplete: o.costIncomplete,
    cropRisk: o.planRisk,
    requestsWaitingForYou: o.pendingRequests,
    deliveredAt: o.deliveredAt,
    notes: cut(o.notes),
  };
}

/** Orders → the list_my_orders result: open orders first (soonest delivery first), then the rest (latest first). */
export function orderListing(orders: OrderInput[], status?: string, product?: string, limit?: number) {
  const sorted = [...orders].sort((a, b) => {
    const ao = OPEN_ORDER.has(a.status), bo = OPEN_ORDER.has(b.status);
    if (ao !== bo) return ao ? -1 : 1;
    return ao ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date);
  });
  const { total, shown, items } = filterAndLimit(status ? sorted.filter((o) => o.status === status) : sorted, product, limit);
  const open = orders.filter((o) => OPEN_ORDER.has(o.status));
  const live = orders.filter((o) => o.status !== "CANCELLED");
  return {
    totals: {
      byStatus: countBy(orders, (o) => o.status),
      openRevenueLkr: sum(open, (o) => o.revenue),
      openStillToSource: open.filter((o) => o.unassigned > 0).length,
      revenueLkr: sum(live, (o) => o.revenue),
      marginLkr: sum(live, (o) => o.margin),
      requestsWaitingForYou: sum(orders, (o) => o.pendingRequests),
    },
    total,
    shown,
    orders: items.map(compactOrder),
  };
}

// ---- My offers on the market (list_my_offers) ----

export type MyOfferInput = Pick<
  ProduceOfferDto,
  | "product"
  | "unit"
  | "quantity"
  | "taken"
  | "available"
  | "unitPrice"
  | "status"
  | "availableFrom"
  | "availableUntil"
  | "upcoming"
  | "expired"
  | "pendingRequests"
  | "visibleTo"
  | "location"
  | "fromLot"
  | "plan"
>;

export function compactMyOffer(o: MyOfferInput) {
  return {
    product: o.product,
    unit: o.unit,
    quantity: o.quantity,
    taken: o.taken,
    available: o.available,
    unitPriceLkr: o.unitPrice,
    status: o.expired && o.status === "OPEN" ? "EXPIRED" : o.status,
    availableFrom: o.availableFrom,
    availableUntil: o.availableUntil,
    upcoming: o.upcoming,
    from: o.fromLot ? `stock lot ${o.fromLot.code}` : o.plan ? `crop (${o.plan.status.toLowerCase()}, harvest from ${o.plan.harvestFrom})` : "produce",
    visibleTo: o.visibleTo,
    location: o.location,
    requestsWaitingForYou: o.pendingRequests,
  };
}

/** The user's own offers → the list_my_offers result: open ones first. */
export function myOfferListing(offers: MyOfferInput[], product?: string, limit?: number) {
  const live = (o: MyOfferInput) => o.status === "OPEN" && !o.expired;
  const sorted = [...offers].sort((a, b) => Number(live(b)) - Number(live(a)));
  const { total, shown, items } = filterAndLimit(sorted, product, limit);
  const open = offers.filter(live);
  return {
    totals: {
      open: open.length,
      openValueLkr: sum(open, (o) => o.available * o.unitPrice),
      soldLkr: sum(offers, (o) => o.taken * o.unitPrice),
      requestsWaitingForYou: sum(offers, (o) => o.pendingRequests),
    },
    total,
    shown,
    offers: items.map(compactMyOffer),
  };
}

// ---- Requests (list_my_requests) ----

export const REQUEST_SIDES = ["selling", "buying"] as const;
export const REQUEST_PLACES = ["market", "off_market"] as const;
export const REQUEST_STATUSES = ["PENDING", "ACCEPTED", "REJECTED", "WITHDRAWN", "CANCELLED"] as const;

export interface RequestSources {
  /** Requests I sent to sell into others' demands and orders. */
  supplySent: Pick<SupplyRequestDto, "status" | "buyer" | "product" | "unit" | "quantity" | "unitPrice" | "date" | "portionDueDate" | "rejectReason" | "notes" | "createdAt">[];
  /** Others' requests to sell into my demands and orders. */
  supplyReceived: Pick<SupplyRequestDto, "status" | "seller" | "product" | "unit" | "quantity" | "unitPrice" | "date" | "portionDueDate" | "rejectReason" | "notes" | "createdAt" | "overCommits">[];
  /** Requests I sent to get others' stock or produce. */
  offerSent: Pick<OfferRequestDto, "status" | "poster" | "product" | "unit" | "quantity" | "unitPrice" | "date" | "rejectReason" | "notes" | "createdAt" | "planRisk">[];
  /** Others' requests on my stock or produce. */
  offerReceived: Pick<OfferRequestDto, "status" | "requester" | "product" | "unit" | "quantity" | "unitPrice" | "date" | "rejectReason" | "notes" | "createdAt" | "exceedsAvailable">[];
  /** Off-market requests with my traders. */
  trades: Pick<TradeRequestDto, "direction" | "status" | "trader" | "product" | "unit" | "quantity" | "unitPrice" | "date" | "rejectReason" | "notes" | "createdAt">[];
}

type RequestRow = {
  side: (typeof REQUEST_SIDES)[number];
  place: (typeof REQUEST_PLACES)[number];
  /** sent: I asked, waiting on them. received: they asked, waiting on me. */
  direction: "sent" | "received";
  with: string;
  product: string;
  unit: string;
  quantity: number;
  unitPriceLkr: number | null;
  date: string;
  status: string;
  needsYourReply: boolean;
  warning: string | null;
  rejectReason: string | null;
  notes: string | null;
  createdAt: string;
};

export function requestRows(src: RequestSources): RequestRow[] {
  const base = (r: { product: string; unit: string; quantity: number; date: string; status: string; rejectReason: string | null; notes: string | null; createdAt: string }) => ({
    product: r.product,
    unit: r.unit,
    quantity: r.quantity,
    date: r.date,
    status: r.status,
    rejectReason: cut(r.rejectReason),
    notes: cut(r.notes),
    createdAt: r.createdAt,
  });
  const rows: RequestRow[] = [
    ...src.supplySent.map((r) => ({ ...base(r), side: "selling" as const, place: "market" as const, direction: "sent" as const, with: shortName(r.buyer), unitPriceLkr: r.unitPrice, needsYourReply: false, warning: null })),
    ...src.offerReceived.map((r) => ({
      ...base(r),
      side: "selling" as const,
      place: "market" as const,
      direction: "received" as const,
      with: shortName(r.requester),
      unitPriceLkr: r.unitPrice,
      needsYourReply: r.status === "PENDING",
      warning: r.status === "PENDING" && r.exceedsAvailable ? "asks for more than is still available" : null,
    })),
    ...src.offerSent.map((r) => ({
      ...base(r),
      side: "buying" as const,
      place: "market" as const,
      direction: "sent" as const,
      with: shortName(r.poster),
      unitPriceLkr: r.unitPrice,
      needsYourReply: false,
      warning: r.planRisk ? `crop ${r.planRisk === "FAILED" ? "failed" : "harvested short"}` : null,
    })),
    ...src.supplyReceived.map((r) => ({
      ...base(r),
      side: "buying" as const,
      place: "market" as const,
      direction: "received" as const,
      with: shortName(r.seller),
      unitPriceLkr: r.unitPrice,
      needsYourReply: r.status === "PENDING",
      warning: r.status === "PENDING" && r.overCommits ? "accepting would cover more than you need" : null,
    })),
    ...src.trades.map((r) => ({
      ...base(r),
      side: r.direction === "SELL" ? ("selling" as const) : ("buying" as const),
      place: "off_market" as const,
      direction: "sent" as const,
      with: r.trader.name,
      unitPriceLkr: r.unitPrice,
      needsYourReply: false,
      warning: null,
    })),
  ];
  // Waiting on me first, then other pending ones, then the rest; newest first within each.
  const rank = (r: RequestRow) => (r.needsYourReply ? 0 : r.status === "PENDING" ? 1 : 2);
  return rows.sort((a, b) => rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt));
}

/** All of the user's requests → the list_my_requests result. */
export function requestListing(src: RequestSources, filter: { side?: string; place?: string; status?: string; product?: string; limit?: number } = {}) {
  const all = requestRows(src);
  const rows = all.filter((r) => (!filter.side || r.side === filter.side) && (!filter.place || r.place === filter.place) && (!filter.status || r.status === filter.status));
  const { total, shown, items } = filterAndLimit(rows, filter.product, filter.limit);
  const pending = all.filter((r) => r.status === "PENDING");
  return {
    totals: {
      needYourReply: all.filter((r) => r.needsYourReply).length,
      waitingOnOthers: pending.filter((r) => !r.needsYourReply).length,
      byStatus: countBy(all, (r) => r.status),
      bySide: countBy(all, (r) => r.side),
    },
    total,
    shown,
    requests: items.map(({ createdAt: _, ...r }) => r),
  };
}

// ---- Produce plans (list_my_produce_plans, suppliers) ----

export type PlanInput = Pick<
  ProducePlanDto,
  | "product"
  | "unit"
  | "expectedQuantity"
  | "status"
  | "statusNote"
  | "plantingDate"
  | "harvestFrom"
  | "harvestUntil"
  | "harvestedQuantity"
  | "harvestedAt"
  | "committed"
  | "risk"
  | "location"
  | "offers"
>;

export function compactPlan(p: PlanInput) {
  const crop = p.harvestedQuantity ?? p.expectedQuantity;
  return {
    product: p.product,
    unit: p.unit,
    status: p.status,
    statusNote: cut(p.statusNote),
    expectedQuantity: p.expectedQuantity,
    harvestedQuantity: p.harvestedQuantity,
    plantingDate: p.plantingDate,
    harvestFrom: p.harvestFrom,
    harvestUntil: p.harvestUntil,
    harvestedAt: p.harvestedAt,
    committed: p.committed,
    uncommitted: round(Math.max(0, crop - p.committed)),
    risk: p.risk,
    location: p.location,
    onMarket: p.offers.map((o) => ({
      status: o.status,
      quantity: o.quantity,
      available: o.available,
      taken: o.taken,
      unitPriceLkr: o.unitPrice,
      requestsWaitingForYou: o.pendingRequests,
    })),
  };
}

/** Produce plans → the list_my_produce_plans result: crops still to harvest first (soonest first). */
export function planListing(plans: PlanInput[], product?: string, limit?: number) {
  const growing = (p: PlanInput) => p.status !== "HARVESTED" && p.status !== "FAILED";
  const sorted = [...plans].sort((a, b) => {
    if (growing(a) !== growing(b)) return growing(a) ? -1 : 1;
    return growing(a) ? a.harvestFrom.localeCompare(b.harvestFrom) : b.harvestFrom.localeCompare(a.harvestFrom);
  });
  const { total, shown, items } = filterAndLimit(sorted, product, limit);
  return {
    totals: {
      byStatus: countBy(plans, (p) => p.status),
      atRisk: plans.filter((p) => p.risk).length,
      notOnMarket: plans.filter((p) => growing(p) && !p.offers.some((o) => o.status === "OPEN")).length,
    },
    total,
    shown,
    plans: items.map(compactPlan),
  };
}
