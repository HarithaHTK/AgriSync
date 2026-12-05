import type { SupplyRequestStatus } from "@/lib/types";

export const REQUEST_STATUSES: SupplyRequestStatus[] = ["PENDING", "ACCEPTED", "REJECTED", "WITHDRAWN", "CANCELLED"];

export const REQUEST_STATUS_LABELS: Record<SupplyRequestStatus, string> = {
  PENDING: "Awaiting review",
  ACCEPTED: "Accepted",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
  CANCELLED: "Cancelled",
};

export const REQUEST_STATUS_SEVERITY: Record<SupplyRequestStatus, "warning" | "success" | "danger" | "secondary"> = {
  PENDING: "warning",
  ACCEPTED: "success",
  REJECTED: "danger",
  WITHDRAWN: "secondary",
  CANCELLED: "secondary",
};

export const REQUEST_STATUS_ICONS: Record<SupplyRequestStatus, string> = {
  PENDING: "pi pi-clock",
  ACCEPTED: "pi pi-check",
  REJECTED: "pi pi-times",
  WITHDRAWN: "pi pi-undo",
  CANCELLED: "pi pi-ban",
};

/** Request total in LKR, to 2 decimals. */
export const requestTotal = (r: { quantity: number; unitPrice: number }) => Math.round(r.quantity * r.unitPrice * 100) / 100;

/** Tabs on the seller's My requests page, kept in `?tab=`. Lives here (not in the client component) so the server page can read it. */
export const MY_REQUEST_TABS = ["selling", "buying"] as const;
export type MyRequestTab = (typeof MY_REQUEST_TABS)[number];

/** The `?tab=` value as a tab, or the first tab. */
export const myRequestTabOf = (raw: string | string[] | undefined): MyRequestTab =>
  (MY_REQUEST_TABS as readonly string[]).includes(raw as string) ? (raw as MyRequestTab) : "selling";

/** Sellers: whether My requests shows requests on the market or off it, kept in `?place=` (Selling / Buying stays in `?tab=`). */
export const REQUEST_PLACES = ["market", "off-market"] as const;
export type RequestPlace = (typeof REQUEST_PLACES)[number];

/** The `?place=` value as a place, or On market. */
export const requestPlaceOf = (raw: string | string[] | undefined): RequestPlace =>
  (REQUEST_PLACES as readonly string[]).includes(raw as string) ? (raw as RequestPlace) : "market";
