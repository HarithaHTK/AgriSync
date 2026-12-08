import type { FeedPostDto } from "../feed/dto/feed.dto.js";
import type { ProduceOfferDto } from "../offers/dto/offer.dto.js";

/** Default and largest number of listings a market tool returns. */
export const DEFAULT_LISTING_LIMIT = 50;
export const MAX_LISTING_LIMIT = 100;
const MAX_PORTIONS = 5;
const MAX_NOTES = 200;

type Person = { firstName: string; lastName: string };
/** "Nimal P.": enough to tell posters apart without full names. */
export const shortName = (p: Person) => `${p.firstName} ${p.lastName ? `${p.lastName[0]}.` : ""}`.trim();
export const cut = (s: string | null, n = MAX_NOTES) => (s && s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** What an AI needs from an open demand post: no ids, no change history. */
export type DemandInput = Pick<
  FeedPostDto,
  "source" | "postedBy" | "product" | "category" | "unit" | "quantity" | "remaining" | "period" | "periodStart" | "periodEnd" | "dueDate" | "portions" | "notes"
>;

export function compactDemand(p: DemandInput) {
  return {
    product: p.product,
    category: p.category,
    unit: p.unit,
    quantity: p.quantity,
    remaining: p.remaining,
    period: p.period,
    periodStart: p.periodStart,
    periodEnd: p.periodEnd,
    dueDate: p.dueDate,
    nextPortions: p.portions
      .filter((x) => x.remaining > 0)
      .slice(0, MAX_PORTIONS)
      .map((x) => ({ dueDate: x.dueDate, remaining: x.remaining })),
    from: p.source === "BUYER" ? "buyer demand" : `${p.source.toLowerCase()} order`,
    postedBy: shortName(p.postedBy),
    notes: cut(p.notes),
  };
}

/** What an AI needs from a produce offer: no ids, requests or lot details. */
export type OfferInput = Pick<
  ProduceOfferDto,
  | "postedBy"
  | "posterRole"
  | "product"
  | "category"
  | "unit"
  | "available"
  | "unitPrice"
  | "availableFrom"
  | "availableUntil"
  | "upcoming"
  | "expired"
  | "location"
  | "pendingRequests"
>;

export function compactOffer(o: OfferInput) {
  return {
    product: o.product,
    category: o.category,
    unit: o.unit,
    available: o.available,
    unitPriceLkr: o.unitPrice,
    availableFrom: o.availableFrom,
    availableUntil: o.availableUntil,
    upcoming: o.upcoming,
    location: o.location,
    from: String(o.posterRole).toLowerCase(),
    postedBy: shortName(o.postedBy),
    pendingRequests: o.pendingRequests,
  };
}

/** Keeps listings whose product contains `product` (any case), up to `limit`, and says how many matched. */
export function filterAndLimit<T extends { product: string }>(rows: T[], product?: string, limit = DEFAULT_LISTING_LIMIT) {
  const needle = product?.trim().toLowerCase();
  const matched = needle ? rows.filter((r) => r.product.toLowerCase().includes(needle)) : rows;
  const shown = matched.slice(0, Math.min(Math.max(1, limit), MAX_LISTING_LIMIT));
  return { total: matched.length, shown: shown.length, items: shown };
}

/** Open demand posts → the list_market_demands result. */
export const demandListing = (posts: DemandInput[], product?: string, limit?: number) => {
  const { total, shown, items } = filterAndLimit(posts.filter((p) => p.remaining > 0), product, limit);
  return { total, shown, demands: items.map(compactDemand) };
};

/** Open offers → the list_market_offers result (expired and sold-out offers left out). */
export const offerListing = (offers: OfferInput[], product?: string, limit?: number) => {
  const { total, shown, items } = filterAndLimit(offers.filter((o) => !o.expired && o.available > 0), product, limit);
  return { total, shown, offers: items.map(compactOffer) };
};
