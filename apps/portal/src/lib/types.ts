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

export type Role = "ADMIN" | "BUYER" | "SELLER" | "SUPPLIER";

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
  /** "/admin", "/seller", "/supplier" or "/dashboard" depending on the role; decided by the backend. */
  redirectTo: string;
}

export const fullName = (u: Pick<User, "firstName" | "lastName">) => `${u.firstName} ${u.lastName}`.trim();

export const ROLE_LABELS: Record<Role, string> = { ADMIN: "Admin", BUYER: "Buyer", SELLER: "Seller", SUPPLIER: "Supplier" };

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

export type DemandFulfillment = "AT_ONCE" | "PORTIONS";
export type DemandStatus = "PENDING" | "PARTIAL" | "FULFILLED" | "OVER";
/** Only SUPPLIED counts as delivered; CANCELLED is ignored in totals. */
export type SupplyStatus = "PENDING" | "AGREED" | "SUPPLIED" | "CANCELLED";

/** Part of a PORTIONS demand: how much is needed by a day inside the period. */
export interface DemandPortion {
  id: string;
  dueDate: string; // YYYY-MM-DD
  quantity: number;
  /** Quantity marked SUPPLIED against this portion. */
  supplied: number;
  /** Everything arranged for this portion except CANCELLED supplies. */
  committed: number;
}

/** How much of a product the user needs over a day, week or month, and how much has been supplied. */
export interface Demand {
  id: string;
  /** Null when the product was deleted. */
  productId: string | null;
  product: string;
  category: string | null;
  period: ConsumptionPeriod;
  periodStart: string;
  periodEnd: string;
  quantity: number;
  unit: string;
  fulfillment: DemandFulfillment;
  /** Empty for AT_ONCE demands; ordered by day. */
  portions: DemandPortion[];
  notes: string | null;
  /** Quantity marked SUPPLIED (delivered). */
  supplied: number;
  agreed: number;
  pending: number;
  /** supplied + agreed + pending. */
  committed: number;
  status: DemandStatus;
  createdAt: string;
}

/** A delivery from a supplier against a demand (quantity in the demand's unit). */
export interface Supply {
  id: string;
  demandId: string;
  portionId: string | null;
  portionDueDate: string | null;
  /** The demand's product; null if it was deleted. */
  productId: string | null;
  product: string;
  unit: string;
  demandPeriod: ConsumptionPeriod;
  demandPeriodStart: string;
  demandPeriodEnd: string;
  supplierName: string;
  /** The buyer's supplier entry, when chosen from their Suppliers list. */
  supplierId: string | null;
  date: string;
  quantity: number;
  unitPrice: number | null;
  notes: string | null;
  status: SupplyStatus;
  /** The consumption record created when it was marked SUPPLIED. */
  consumptionRecordId: string | null;
  /** The seller's supply request this came from, when accepted from the feed. */
  requestId: string | null;
  createdAt: string;
}

export type FeedPostStatus = "OPEN" | "CLOSED";
/** Who can see something on the market: posters tick any mix of buyers, sellers and suppliers. */
export const MARKET_ROLES = ["BUYER", "SELLER", "SUPPLIER"] as const;
export type MarketRole = (typeof MARKET_ROLES)[number];
/** BUYER: a buyer's demand. SELLER: the unassigned part of a seller's order. */
export type FeedPostSource = "BUYER" | "SELLER" | "SUPPLIER";
export type FeedPostEventType = "PUBLISHED" | "INCREASED" | "REDUCED" | "ARRANGED" | "CLOSED" | "REOPENED" | "WITHDRAWN";

/** One change to a feed post; `previous*` are set when that value changed. */
export interface FeedPostEvent {
  id: string;
  type: FeedPostEventType;
  quantity: number;
  remaining: number;
  previousQuantity: number | null;
  previousRemaining: number | null;
  createdAt: string;
}

/** A buyer's demand or a seller's order published to the AgriSync feed. Kept in step with its source; closed posts stay listed. */
export interface FeedPost {
  id: string;
  source: FeedPostSource;
  /** Who sees it. Buyers only view; sellers and suppliers can offer to supply. */
  visibleTo: MarketRole[];
  /** Buyer posts; null once the buyer deleted the demand. */
  demandId: string | null;
  /** Seller posts: the seller's order. */
  orderId: string | null;
  /** The buyer or seller who published it. */
  postedBy: { firstName: string; lastName: string };
  /** Seller posts: the day the seller needs it by. */
  dueDate: string | null;
  product: string;
  category: string | null;
  period: ConsumptionPeriod;
  periodStart: string;
  periodEnd: string;
  unit: string;
  fulfillment: DemandFulfillment;
  notes: string | null;
  quantity: number;
  supplied: number;
  /** Agreed + supplied; pending supplies don't count. */
  arranged: number;
  /** Still needed: quantity − arranged. The post closes at 0. */
  remaining: number;
  /** `id` is the demand portion; sellers pass it when requesting to supply that portion. */
  portions: { id: string; dueDate: string; quantity: number; remaining: number }[];
  status: FeedPostStatus;
  closedAt: string | null;
  publishedAt: string;
  updatedAt: string;
  /** Newest first. */
  events: FeedPostEvent[];
}

export type SupplyRequestStatus = "PENDING" | "ACCEPTED" | "REJECTED" | "WITHDRAWN" | "CANCELLED";

/**
 * A request, made from a feed post, to supply part of what it needs. `seller` is the requester (a seller or supplier);
 * `buyer` is who decides: the buyer of a demand, or the seller of an order (targetOrderId).
 */
/** The other side of a deal. */
export interface Party {
  firstName: string;
  lastName: string;
  email: string;
}

export interface SupplyRequest {
  id: string;
  /** Uploaded history: read-only, and only the uploader sees it. */
  imported: boolean;
  status: SupplyRequestStatus;
  /** The requester's user id; buyers can look them up (seller details). */
  sellerId: string;
  seller: Party;
  requesterRole: "BUYER" | "SELLER" | "SUPPLIER";
  buyer: Party;
  recipientRole: "BUYER" | "SELLER" | "SUPPLIER";
  /** Set when the request is on a seller's order post. */
  targetOrderId: string | null;
  /** The order piece created when the seller accepted it. */
  pieceId: string | null;
  pieceStatus: OrderPieceStatus | null;
  /** Null once the post was removed. */
  postId: string | null;
  postStatus: FeedPostStatus | null;
  /** Null once the demand was deleted. */
  demandId: string | null;
  portionId: string | null;
  portionDueDate: string | null;
  product: string;
  unit: string;
  period: ConsumptionPeriod;
  periodStart: string;
  periodEnd: string;
  quantity: number;
  /** LKR per unit. */
  unitPrice: number;
  /** Proposed delivery day. */
  date: string;
  notes: string | null;
  rejectReason: string | null;
  /** The supply created when the buyer accepted it. */
  supplyId: string | null;
  /** The requester's order, created when a buyer accepted it. */
  orderId: string | null;
  /** Set when the deal came from a request on a produce offer; the offer's poster is `seller`. */
  offerId: string | null;
  /** Buyer view: accepting would go over what's still not arranged (pending supplies included). */
  overCommits: boolean;
  decidedAt: string | null;
  createdAt: string;
}

export type SellerOrderStatus = "IN_PROGRESS" | "READY" | "DELIVERED" | "CANCELLED";
export type OrderPieceStatus = "PENDING" | "CONFIRMED" | "RECEIVED" | "CANCELLED";

/** Part of an order the seller sources from a smaller supplier. */
export interface OrderPiece {
  id: string;
  supplierName: string;
  supplierPhone: string | null;
  quantity: number;
  /** LKR per unit the seller pays, when known. */
  unitPrice: number | null;
  /** Pickup day. */
  date: string;
  notes: string | null;
  status: OrderPieceStatus;
  /** The AgriSync supplier, when the piece came from their request on the suppliers' feed. */
  supplierUserId: string | null;
  createdAt: string;
}

/** An accepted supply request the seller fills, optionally split into pieces from smaller suppliers. */
export interface SellerOrder {
  id: string;
  /** Uploaded history: read-only, and only the uploader sees it. */
  imported: boolean;
  requestId: string;
  status: SellerOrderStatus;
  notes: string | null;
  buyer: Party;
  product: string;
  unit: string;
  period: ConsumptionPeriod;
  periodStart: string;
  periodEnd: string;
  portionDueDate: string | null;
  quantity: number;
  /** LKR per unit the buyer pays. */
  unitPrice: number;
  /** Agreed delivery day. */
  date: string;
  /** The buyer's supply for this order; null when the buyer deleted it. */
  buyerSupplyStatus: SupplyStatus | null;
  pieces: OrderPiece[];
  assigned: number;
  received: number;
  unassigned: number;
  revenue: number;
  cost: number;
  margin: number;
  /** Some active pieces have no unit price, so cost is incomplete. */
  costIncomplete: boolean;
  /** The order's post on the suppliers' feed, if published. */
  post: { id: string; status: FeedPostStatus; visibleTo: MarketRole[] } | null;
  /** Suppliers' requests on this order waiting for a decision. */
  pendingRequests: number;
  deliveredAt: string | null;
  createdAt: string;
}

export type TraderTab = "BUYER" | "SELLER" | "SUPPLIER" | "NOT_ON_AGRISYNC";

/**
 * A row in the Traders list: an entry the user saved (contactId), an AgriSync user they've dealt with (userId), or
 * both. A trader not on AgriSync yet is a placeholder account known by email; it's claimed when they sign up.
 */
export interface Trader {
  /** Stable row key: the entry id, or `user:<userId>` for a trader that isn't saved. */
  id: string;
  contactId: string | null;
  userId: string | null;
  tab: TraderTab;
  name: string;
  email: string | null;
  phone: string | null;
  location: string | null;
  /** What they trade, free text. */
  products: string | null;
  notes: string | null;
  /** An invite link is out and hasn't been used yet. */
  invited: boolean;
  invitedAt: string | null;
  /** Requests, orders and order pieces between you, uploaded history included. */
  deals: number;
  lastDealDate: string | null;
  /** Supplies a buyer recorded from them. */
  supplyCount: number;
  lastSupplyDate: string | null;
  /** When they joined AgriSync (null: not on AgriSync). */
  memberSince: string | null;
}

/** A link the trader opens to create their account, linked to the inviter's entry. */
export interface TraderInvite {
  token: string;
  url: string;
  trader: Trader;
}

/** What the sign-up page shows for an invite link. */
export interface InvitePreview {
  inviterName: string;
  name: string;
  email: string | null;
}

/** Basic details of an AgriSync user the viewer has dealt with. */
export interface TraderDetails {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: "BUYER" | "SELLER" | "SUPPLIER" | null;
  memberSince: string | null;
  requests: { total: number; pending: number; accepted: number; rejected: number; delivered: number };
  /** The viewer's saved entry for them, if any. */
  contactId: string | null;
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

/** DRAFT: saved in My stocks, not on the market yet. */
export type ProduceOfferStatus = "DRAFT" | "OPEN" | "CLOSED";
export type OfferRequestStatus = SupplyRequestStatus;
export type OfferPosterRole = "BUYER" | "SELLER" | "SUPPLIER";
export type OfferRequesterRole = "BUYER" | "SELLER" | "SUPPLIER";
/** What a request is for: a buyer's demand, a seller's order, or a seller's own stock. */
export type OfferRequestPurpose = "DEMAND" | "ORDER" | "STOCK";

/**
 * A request for part of a produce offer: a buyer's against one of their demands, or a seller's against one of their
 * orders. The poster decides; accepting creates the deal (a supply and an order for the poster, or an order piece).
 */
export interface OfferRequest {
  id: string;
  /** Uploaded history: read-only, and only the uploader sees it. */
  imported: boolean;
  status: OfferRequestStatus;
  /** Null once the offer was deleted. */
  offerId: string | null;
  offerStatus: ProduceOfferStatus | null;
  requesterId: string;
  requester: Party;
  requesterRole: OfferRequesterRole;
  poster: Party;
  posterRole: OfferPosterRole;
  demandId: string | null;
  portionId: string | null;
  portionDueDate: string | null;
  orderId: string | null;
  purpose: OfferRequestPurpose;
  /** Stock requests: the offer the seller listed this stock in, once they did. */
  stockOfferId: string | null;
  product: string;
  unit: string;
  quantity: number;
  /** The offer's price when requested, LKR per unit. */
  unitPrice: number;
  /** Day the requester wants it. */
  date: string;
  notes: string | null;
  rejectReason: string | null;
  supplyRequestId: string | null;
  /** Buyer deals: the poster's order, once accepted. */
  dealOrderId: string | null;
  /** Seller order requests: the supplier piece's status on the seller's order, once accepted. */
  pieceStatus: OrderPieceStatus | null;
  /** Poster view: the offer no longer has this much available. */
  exceedsAvailable: boolean;
  decidedAt: string | null;
  createdAt: string;
}

/** Produce a seller or supplier published to the market. */
export interface ProduceOffer {
  id: string;
  /** Uploaded history: read-only, and only the uploader sees it. */
  imported: boolean;
  posterId: string;
  postedBy: { firstName: string; lastName: string };
  posterRole: OfferPosterRole;
  product: string;
  category: string | null;
  unit: string;
  quantity: number;
  /** LKR per unit. */
  unitPrice: number;
  availableFrom: string;
  availableUntil: string | null;
  location: string | null;
  notes: string | null;
  /** Quantity in accepted requests. */
  taken: number;
  /** What can still be requested. */
  available: number;
  status: ProduceOfferStatus;
  /** Who sees it on the market. Empty for drafts. */
  visibleTo: MarketRole[];
  /** The available-until day has passed. */
  expired: boolean;
  /** Poster view only. */
  pendingRequests: number;
  /** Poster view only: every request on it, newest first. */
  requests: OfferRequest[];
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
