import type { OfferPosterRole, PlanRisk, ProduceOffer, ProducePlanStatus } from "@/lib/types";
import { formatDue, formatQty } from "../supply-demand/demand-utils";

/** Offer requests use the same statuses (and labels) as feed supply requests. */
export { REQUEST_STATUS_ICONS, REQUEST_STATUS_LABELS, REQUEST_STATUS_SEVERITY, requestTotal } from "../supply-requests/request-utils";

export const POSTER_LABEL: Record<OfferPosterRole, string> = { BUYER: "Buyer", SELLER: "Seller", SUPPLIER: "Supplier" };
export const POSTER_ICON: Record<OfferPosterRole, string> = { BUYER: "pi pi-building", SELLER: "pi pi-briefcase", SUPPLIER: "pi pi-sun" };

/** "From Thu, 3 Dec" or "Thu, 3 Dec – Sun, 20 Dec". */
export const availabilityText = (o: Pick<ProduceOffer, "availableFrom" | "availableUntil">) =>
  o.availableUntil ? `${formatDue(o.availableFrom)} – ${formatDue(o.availableUntil)}` : `From ${formatDue(o.availableFrom)}`;

/** Where an offer stands, as a tag. */
export function offerState(o: ProduceOffer, mine = false): { label: string; icon: string; severity: "success" | "secondary" | "warning" | "info" } {
  if (o.status === "DRAFT") return { label: "Not on market", icon: "pi pi-eye-slash", severity: "secondary" };
  if (o.status === "CLOSED") return { label: o.available > 0 ? "Closed" : "Sold out", icon: "pi pi-lock", severity: "secondary" };
  if (o.expired) return { label: "Expired", icon: "pi pi-calendar-times", severity: "warning" };
  return mine ? { label: "On market", icon: "pi pi-megaphone", severity: "info" } : { label: "Open", icon: "pi pi-shop", severity: "success" };
}

const CROP_LABEL: Record<ProducePlanStatus, string> = {
  PLANNED: "Planned",
  PLANTED: "Planted",
  GROWING: "Growing",
  HARVESTED: "Harvested",
  FAILED: "Failed",
};

/**
 * A pre-harvest offer, as a tag: "Pre-harvest · Growing · harvest Thu, 5 Jan". Buyers and sellers can commit to it now;
 * it isn't stock yet. Null for produce on hand.
 */
export function harvestTag(o: Pick<ProduceOffer, "plan" | "upcoming" | "availableFrom">): { label: string; icon: string } | null {
  if (o.plan && (o.plan.status === "PLANNED" || o.plan.status === "PLANTED" || o.plan.status === "GROWING")) {
    return { label: `Pre-harvest · ${CROP_LABEL[o.plan.status]} · harvest ${formatDue(o.plan.harvestFrom)}`, icon: "pi pi-sun" };
  }
  if (o.upcoming) return { label: `Upcoming · from ${formatDue(o.availableFrom)}`, icon: "pi pi-clock" };
  return null;
}

/** Deals on a crop sold before harvest that are at risk, as a tag. */
export const PLAN_RISK_TAG: Record<PlanRisk, { label: string; title: string }> = {
  FAILED: { label: "Crop failed", title: "The farmer's crop failed. Cancel, or source this elsewhere." },
  SHORTFALL: { label: "Harvest short", title: "The harvest came in below what was sold. Agree what's delivered, or source the rest elsewhere." },
};

export const qtyOf = (unit: string) => (n: number) => `${formatQty(n)} ${unit}`;

/** Where a portal's Market lives: the buyer's is /dashboard/market, sellers' and suppliers' /…/feed. */
export const marketHrefOf = (basePath: string) => (basePath === "/dashboard" ? "/dashboard/market" : `${basePath}/feed`);

/** Tabs on the seller and supplier Market pages, kept in `?tab=`. Lives here (not in the client component) so the server pages can read it. */
export const MARKET_TABS = ["products", "demands", "stocks", "produced", "land"] as const;
export type MarketTab = (typeof MARKET_TABS)[number];

/** Old `?tab=` values (from before buyers' and sellers' stock were merged), so saved links still land on the right tab. */
const LEGACY_MARKET_TABS: Record<string, MarketTab> = { buyers: "stocks", sellers: "stocks", suppliers: "produced" };

/** The `?tab=` value as a market tab, or the first tab (Products). */
export const marketTabOf = (raw: string | string[] | undefined): MarketTab =>
  (MARKET_TABS as readonly string[]).includes(raw as string)
    ? (raw as MarketTab)
    : (LEGACY_MARKET_TABS[raw as string] ?? "products");
