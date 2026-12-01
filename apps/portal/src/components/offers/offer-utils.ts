import type { OfferPosterRole, ProduceOffer } from "@/lib/types";
import { formatDue, formatQty } from "../supply-demand/demand-utils";

/** Offer requests use the same statuses (and labels) as feed supply requests. */
export { REQUEST_STATUS_ICONS, REQUEST_STATUS_LABELS, REQUEST_STATUS_SEVERITY, requestTotal } from "../supply-requests/request-utils";

export const POSTER_LABEL: Record<OfferPosterRole, string> = { SELLER: "Seller", SUPPLIER: "Supplier" };
export const POSTER_ICON: Record<OfferPosterRole, string> = { SELLER: "pi pi-briefcase", SUPPLIER: "pi pi-sun" };

/** "From Thu, 3 Dec" or "Thu, 3 Dec – Sun, 20 Dec". */
export const availabilityText = (o: Pick<ProduceOffer, "availableFrom" | "availableUntil">) =>
  o.availableUntil ? `${formatDue(o.availableFrom)} – ${formatDue(o.availableUntil)}` : `From ${formatDue(o.availableFrom)}`;

/** Where an offer stands, as a tag. */
export function offerState(o: ProduceOffer): { label: string; icon: string; severity: "success" | "secondary" | "warning" } {
  if (o.status === "CLOSED") return { label: o.available > 0 ? "Closed" : "Sold out", icon: "pi pi-lock", severity: "secondary" };
  if (o.expired) return { label: "Expired", icon: "pi pi-calendar-times", severity: "warning" };
  return { label: "Open", icon: "pi pi-shop", severity: "success" };
}

export const qtyOf = (unit: string) => (n: number) => `${formatQty(n)} ${unit}`;

/** Tabs on the seller Market page, kept in `?tab=`. Lives here (not in the client component) so the server page can read it. */
export const SELLER_MARKET_TABS = ["demands", "sellers", "suppliers"] as const;
export type SellerMarketTab = (typeof SELLER_MARKET_TABS)[number];
