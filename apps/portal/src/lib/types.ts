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

/** Languages the AI answers in. Mirrors AiLanguage in docs/openapi.yaml. */
export type AiLanguage = "EN" | "SI" | "TA";

/** The AI language choices, each named in its own language. */
export const AI_LANGUAGES: { value: AiLanguage; label: string }[] = [
  { value: "EN", label: "English" },
  { value: "SI", label: "සිංහල" },
  { value: "TA", label: "தமிழ்" },
];

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  /** Whether AI briefs show. The user switches it in the profile menu. */
  aiBriefs: boolean;
  /** The language AI answers (assistant, AI chat, briefs) come in. The user picks it in the profile menu. */
  aiLanguage: AiLanguage;
  createdAt: string;
}

export interface AuthResponse {
  user: User;
  /** "/admin", "/seller", "/supplier" or "/dashboard" depending on the role; decided by the backend. */
  redirectTo: string;
}

/** A user as admins see them (GET /api/admin/users). Mirrors AdminUser in docs/openapi.yaml. */
export interface AdminUser extends User {
  /** Set while an admin has suspended the account (it can't sign in); null when active. */
  suspendedAt: string | null;
  suspendedReason: string | null;
  lastLoginAt: string | null;
}

/** Whether each AI feature works right now. Mirrors EffectiveAi in docs/openapi.yaml. */
export interface EffectiveAi {
  /** Gemini is configured on the server (needed by the assistant, AI chat and briefs). */
  configured: boolean;
  assistant: boolean;
  chat: boolean;
  briefs: boolean;
  mcp: boolean;
}

/** System-wide AI switches (GET /api/admin/ai-settings). Mirrors AiSettings in docs/openapi.yaml. */
export interface AiSettings {
  aiEnabled: boolean;
  mcpEnabled: boolean;
  briefsEnabled: boolean;
  chatEnabled: boolean;
  assistantEnabled: boolean;
  effective: EffectiveAi;
  updatedAt: string | null;
  updatedBy: string | null;
}

/** Admin dashboard numbers (GET /api/admin/dashboard). Mirrors AdminDashboard in docs/openapi.yaml. */
export interface AdminDashboard {
  users: {
    total: number;
    byRole: Record<Role, number>;
    active: number;
    suspended: number;
    newLast30Days: number;
    pendingInvites: number;
    signupsByDay: { date: string; count: number }[];
    recentSignIns: { id: string; name: string; email: string; role: Role; lastLoginAt: string }[];
    /** Traders users added who aren't on AgriSync yet. */
    placeholders: {
      total: number;
      invited: number;
      newLast30Days: number;
      mostAdded: { id: string; name: string; email: string; traderCount: number; invited: boolean }[];
    };
  };
  ai: {
    effective: EffectiveAi;
    savedChats: number;
    chatsLast30Days: number;
    activeMcpTokens: number;
    mcpUsers: number;
    briefsOffUsers: number;
  };
  marketplace: {
    openDemands: number;
    openOffers: number;
    ordersThisMonth: number;
    ordersByStatus: Record<"IN_PROGRESS" | "READY" | "DELIVERED" | "CANCELLED", number>;
  };
  generatedAt: string;
}

/** A pending account invite (GET /api/admin/invites). Mirrors AccountInvite in docs/openapi.yaml. */
/** What a bulk admin action did: the ids changed, and the ones skipped with why. */
export interface BulkResult {
  done: string[];
  failed: { id: string; name: string; reason: string }[];
}

/** A trader users added who isn't on AgriSync yet (GET /api/admin/placeholders). */
export interface AdminPlaceholder {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  location: string | null;
  addedBy: { id: string; name: string; email: string } | null;
  /** How many users have them in their traders. */
  traderCount: number;
  /** The pending invite for their email, if any. */
  invite: { id: string; role: Role; expiresAt: string } | null;
  createdAt: string;
}

export interface AccountInvite {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: Role;
  invitedBy: string | null;
  expiresAt: string;
  createdAt: string;
}

/** A new or renewed invite plus its one-time token (shown once). */
export interface CreatedAccountInvite {
  invite: AccountInvite;
  token: string;
}

/** What an account invite link signs you up as (GET /api/auth/invites/:token). */
export interface AccountInvitePreview {
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: Role;
  expiresAt: string;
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
  /** The trader it comes from, when known. */
  traderId: string | null;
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

/** Who a shared view is for: buyers (/dashboard), sellers (/seller) or suppliers (/supplier). */
export type Viewer = MarketRole;

/** Where a seller or supplier portal lives; shared seller/supplier views build their links from it. */
export type TraderPortalPath = "/seller" | "/supplier";

/** Any trading portal: buyers (/dashboard), sellers or suppliers. */
export type PortalPath = "/dashboard" | TraderPortalPath;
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
export interface SupplyRequest {
  id: string;
  status: SupplyRequestStatus;
  /** The requester's user id; buyers can look them up (seller details). */
  sellerId: string;
  seller: { firstName: string; lastName: string };
  requesterRole: "BUYER" | "SELLER" | "SUPPLIER";
  buyer: { firstName: string; lastName: string };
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
  /** Set when the seller received it into their stock; it then counts toward the order through its lot. */
  lotId: string | null;
  lotCode: string | null;
  createdAt: string;
}

/** Stock taken from one of the seller's lots for an order. */
export interface OrderStockLine {
  lotId: string | null;
  lotCode: string;
  supplierName: string;
  quality: StockQuality | null;
  bestBefore: string | null;
  quantity: number;
}

/** Stock from the seller's lots assigned to an order (not taken back). */
export interface OrderStock {
  id: string;
  code: string;
  quantity: number;
  lines: OrderStockLine[];
  assignedAt: string;
}

/** An accepted supply request the seller fills, optionally split into pieces from smaller suppliers. */
export interface SellerOrder {
  id: string;
  /** Market orders: the accepted supply request. */
  requestId: string | null;
  /** MARKET: from an accepted request on the market. MANUAL: entered by the seller, off-market. */
  source: "MARKET" | "MANUAL";
  /** Off-market orders: the trader it's for. */
  trader: { id: string; name: string; phone: string | null } | null;
  /** Off-market orders made from an accepted selling request. */
  fromTradeRequestId: string | null;
  /** Who it's for: the market buyer or the trader. */
  buyerName: string;
  status: SellerOrderStatus;
  notes: string | null;
  buyer: { firstName: string; lastName: string };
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
  /** Supplier orders: the piece of the seller's order it fills, as it stands on the seller's side. */
  buyerPieceStatus: OrderPieceStatus | null;
  /** Orders for a crop sold before harvest: it failed, or was harvested short. */
  planRisk: PlanRisk | null;
  pieces: OrderPiece[];
  /** Stock from the seller's own lots assigned to this order. */
  stock: OrderStock[];
  fromStock: number;
  /** Pieces (not cancelled, not received into stock) plus stock from lots. */
  assigned: number;
  /** Received pieces plus stock from lots. */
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

/** Basic details of a seller who has sent the buyer supply requests. */
export interface SellerDetails {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  memberSince: string;
  requests: { total: number; pending: number; accepted: number; rejected: number; delivered: number };
  /** The user's trader for them, if they're in the list. */
  traderId: string | null;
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
export type OfferMarketSection = "STOCK" | "PRODUCED";
export type OfferRequesterRole = "BUYER" | "SELLER" | "SUPPLIER";
/** What a request is for: a buyer's demand, a seller's order, or a seller's own stock. */
export type OfferRequestPurpose = "DEMAND" | "ORDER" | "STOCK";

/**
 * A request for part of a produce offer: a buyer's against one of their demands, or a seller's against one of their
 * orders. The poster decides; accepting creates the deal (a supply and an order for the poster, or an order piece).
 */
export interface OfferRequest {
  id: string;
  status: OfferRequestStatus;
  /** Null once the offer was deleted. */
  offerId: string | null;
  offerStatus: ProduceOfferStatus | null;
  requesterId: string;
  requester: { firstName: string; lastName: string };
  requesterRole: OfferRequesterRole;
  poster: { firstName: string; lastName: string };
  posterRole: OfferPosterRole;
  demandId: string | null;
  portionId: string | null;
  portionDueDate: string | null;
  orderId: string | null;
  purpose: OfferRequestPurpose;
  /** Sellers' stock purchases: when received into stock. */
  receivedAt: string | null;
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
  /** Deals on a crop sold before harvest: it failed, or was harvested short of what was sold. */
  planRisk: PlanRisk | null;
  decidedAt: string | null;
  createdAt: string;
}

/** Why deals on a crop sold before harvest are at risk. */
export type PlanRisk = "FAILED" | "SHORTFALL";

/** The crop a pre-harvest offer sells: its status and harvest window. */
export interface OfferPlan {
  status: ProducePlanStatus;
  harvestFrom: string;
  harvestUntil: string | null;
  expectedQuantity: number;
}

/** Produce a seller or supplier published to the market. */
export interface ProduceOffer {
  id: string;
  posterId: string;
  postedBy: { firstName: string; lastName: string };
  posterRole: OfferPosterRole;
  /** Which Market tab it's on: STOCK (produce on hand, incl. a supplier's harvested crop) or PRODUCED (a crop not in stock yet). */
  section: OfferMarketSection;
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
  /** Poster view: the stock lot it was posted from (its quantity was set aside from the lot). Null otherwise. */
  fromLot: { id: string; code: string } | null;
  /** The produce plan it's selling before harvest (suppliers), if any. */
  producePlanId: string | null;
  /** The crop it sells before harvest, if any. */
  plan: OfferPlan | null;
  /** Not on hand yet: a crop still in the ground, or available only from a later day. */
  upcoming: boolean;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// ---- Stock (buyer's lots from delivered supplies) ----

export type StockQuality = "EXCELLENT" | "GOOD" | "FAIR" | "POOR";
/** MARKET: set aside for a market post (what doesn't sell can be taken back). */
export type StockReleaseKind = "USED" | "DISCARDED" | "MARKET";
/** AWAITING_INSPECTION lots aren't allocated; EXPIRING is within 2 days of best-before. */
/** EXTRA: its extra-from day is reached, so it can be sold on the market until best-before. */
export type StockLotState = "AWAITING_INSPECTION" | "FRESH" | "EXPIRING" | "EXTRA" | "EXPIRED" | "DEPLETED";

export interface StockRelease {
  id: string;
  kind: StockReleaseKind;
  quantity: number;
  reason: string | null;
  releasedAt: string;
}

/** A batch in stock: a buyer's delivered supply, or a seller's received purchase or order piece. `code` is marked on the physical stock. */
export interface StockLot {
  id: string;
  code: string;
  /** Buyers: the delivered supply it came from. */
  supplyId: string | null;
  /** Sellers: the purchase it came from. */
  offerRequestId: string | null;
  /** Sellers: the order piece received into stock as this lot. */
  pieceId: string | null;
  /** Buyers: added by hand on My stocks (not from a delivery). */
  manual: boolean;
  productId: string | null;
  product: string;
  category: string | null;
  unit: string;
  supplierName: string;
  quantity: number;
  remaining: number;
  stockedAt: string;
  quality: StockQuality | null;
  bestBefore: string | null;
  /** From this day it counts as extra stock to sell on the market. */
  sellFrom: string | null;
  /** Set aside for market posts and not sold yet (not part of remaining). */
  onMarket: number;
  daysLeft: number | null;
  state: StockLotState;
  inspectedBy: string | null;
  inspectedAt: string | null;
  storageLocation: string | null;
  temperatureC: number | null;
  moisturePct: number | null;
  notes: string | null;
  /** Newest first. */
  releases: StockRelease[];
  createdAt: string;
}

export interface AllocationLine {
  lot: StockLot;
  take: number;
  remainingAfter: number;
}

/** An open demand for a product, as listed with a release plan. */
export interface AllocationDemand {
  id: string;
  period: ConsumptionPeriod;
  periodStart: string;
  periodEnd: string;
  quantity: number;
  supplied: number;
  agreed: number;
  pending: number;
  /** Not matched by any supply yet. */
  open: number;
  notes: string | null;
  /** Its market post; null when never published. */
  post: { status: FeedPostStatus; visibleTo: MarketRole[] } | null;
}

/** Which lots cover a need, earliest best-before first. */
export interface AllocationPlan {
  product: string;
  unit: string | null;
  /** The day it's needed; lots are checked against this day. */
  neededOn: string;
  requested: number;
  covered: number;
  shortfall: number;
  available: number;
  /** Supplies of this product expected by the needed day (not in stock yet, so not in the plan). */
  incoming: {
    agreedSupplies: number;
    agreedQuantity: number;
    pendingSupplies: number;
    pendingQuantity: number;
    /** Soonest first. */
    supplies: { id: string; demandId: string; supplierName: string; date: string; quantity: number; status: "PENDING" | "AGREED" }[];
  };
  /** Open demands for the product due by the needed day (started by then, not over, not fully committed). */
  demands: AllocationDemand[];
  /** How much of the shortfall is already handled. */
  shortage: { expected: number; askedFor: number; uncovered: number };
  lines: AllocationLine[];
  skipped: { expiredLots: number; expiredQuantity: number; awaitingInspectionLots: number; awaitingInspectionQuantity: number };
  released: boolean;
  /** The saved release; null for a preview. */
  allocationId: string | null;
  code: string | null;
}

/** One line of a release plan, as it was when released. */
export interface StockAllocationLine {
  releaseId: string;
  lotId: string | null;
  lotCode: string;
  supplierName: string;
  stockedAt: string;
  quality: StockQuality | null;
  bestBefore: string | null;
  take: number;
  remainingAfter: number | null;
}

/** A release from stock and its release plan (lines in the order the lots were used). */
export interface StockAllocation {
  id: string;
  code: string;
  productId: string | null;
  product: string;
  category: string | null;
  unit: string;
  requested: number;
  covered: number;
  shortfall: number;
  reason: string | null;
  /** The day it was needed for. */
  neededOn: string;
  /** Set once cancelled: its quantities went back into the lots. */
  cancelledAt: string | null;
  cancelReason: string | null;
  releasedAt: string;
  lines: StockAllocationLine[];
}

/** An accepted supply on its way: PENDING may come, AGREED is confirmed. */
export interface IncomingSupply {
  id: string;
  /** The demand it's for (null for a seller's purchases and order pieces, in insights). */
  demandId: string | null;
  productId: string | null;
  product: string;
  category: string | null;
  unit: string;
  supplierName: string;
  date: string;
  quantity: number;
  unitPrice: number | null;
  status: "PENDING" | "AGREED";
  notes: string | null;
}

/** How a product's stock behaved, from its lot history. */
export interface StockInsight {
  productId: string | null;
  product: string;
  category: string | null;
  unit: string;
  lots: number;
  received: number;
  inStock: number;
  used: number;
  discarded: number;
  expired: number;
  wastePct: number;
  avgShelfLifeDays: number | null;
  avgDaysToDeplete: number | null;
  incomingPending: number;
  incomingAgreed: number;
  lastStockedAt: string | null;
}

/**
 * Where the money paid for stock went, by quantity and LKR at the lot's supply price.
 * received = inStock + used + onMarket + sold + wasted.
 */
export interface StockMoneySplit {
  received: number;
  paid: number;
  inStock: number;
  inStockValue: number;
  used: number;
  usedCost: number;
  onMarket: number;
  onMarketCost: number;
  sold: number;
  soldCost: number;
  revenue: number;
  marketProfit: number;
  wasted: number;
  wasteCost: number;
}

/** Money flow of one stock lot. */
export interface StockFinanceLot extends StockMoneySplit {
  lotId: string;
  code: string;
  productId: string | null;
  product: string;
  category: string | null;
  unit: string;
  supplierName: string;
  stockedAt: string;
  state: StockLotState;
  unitPrice: number;
  /** False when no purchase price is recorded (e.g. own harvest): its money figures are understated. */
  costKnown: boolean;
}

/** Money flow of all lots of one product, plus what its incoming supplies will cost. */
export interface StockFinanceProduct extends StockMoneySplit {
  productId: string | null;
  product: string;
  category: string | null;
  unit: string;
  lots: number;
  toPay: number;
}

/** A supply on its way and what it will cost (null when no price is set). */
export interface StockFinanceIncoming extends IncomingSupply {
  amount: number | null;
}

/** How money moves through the buyer's stock: paid, to pay, wasted and earned. */
export interface StockFinance {
  totals: {
    paid: number;
    inStockValue: number;
    usedCost: number;
    onMarketCost: number;
    soldCost: number;
    revenue: number;
    marketProfit: number;
    wasteCost: number;
    toPayAgreed: number;
    toPayPending: number;
    unpricedIncoming: number;
    /** Lots with no known purchase price (valued at 0). */
    unpricedLots: number;
  };
  byProduct: StockFinanceProduct[];
  lots: StockFinanceLot[];
  incoming: StockFinanceIncoming[];
}

/** SHORT: not enough even with what's coming. COVERED_LATER: enough once it arrives. COVERED: enough for sale now. NO_DEMAND: supply only. */
export type MarketBalance = "SHORT" | "COVERED_LATER" | "COVERED" | "NO_DEMAND";

/** Demand vs supply for one product on the market (grouped by name and unit across users). */
export interface MarketProductInsight {
  product: string;
  category: string | null;
  unit: string;
  needed: number;
  arranged: number;
  posts: number;
  requesters: number;
  neededBy: string | null;
  forSale: number;
  offers: number;
  sellers: number;
  price: { min: number; max: number; avg: number } | null;
  forSaleBy: { producers: number; sellers: number; buyers: number };
  coming: number;
  comingFromProducers: number;
  nextFrom: string | null;
  balance: number;
  status: MarketBalance;
}

export interface MarketWeekLine {
  product: string;
  unit: string;
  quantity: number;
  fromProducers: number;
}

/** What comes to market and what's needed in one week (Monday start). */
export interface MarketWeek {
  weekStart: string;
  coming: MarketWeekLine[];
  needed: MarketWeekLine[];
}

/** What the market needs, what's for sale now, and what's coming. */
export interface MarketInsights {
  totals: {
    productsInDemand: number;
    productsShort: number;
    productsForSale: number;
    demandPosts: number;
    offersForSale: number;
    offersComing: number;
    nextFrom: string | null;
    byUnit: { unit: string; needed: number; forSale: number; coming: number }[];
  };
  products: MarketProductInsight[];
  weeks: MarketWeek[];
}

/** Stock moved to waste (discarded) from a lot. */
export interface WasteRecord {
  id: string;
  wastedAt: string;
  quantity: number;
  reason: string | null;
  lotId: string | null;
  lotCode: string;
  product: string;
  category: string | null;
  unit: string;
  supplierName: string;
  stockedAt: string | null;
  quality: StockQuality | null;
  bestBefore: string | null;
}

// ---- Seller stock ----

/** Supply a seller asked for, accepted but not received yet: a purchase for stock, or a supplier's piece of an order. */
export interface SellerIncoming {
  /**
   * PURCHASE: bought on the market for stock. TRADE: bought off-market from a trader. PIECE: a supplier's piece of an
   * order. SUPPLY: a supply on one of the seller's stock demands. PRODUCE: a supplier's own crop, not harvested yet.
   */
  kind: "PURCHASE" | "PIECE" | "TRADE" | "SUPPLY" | "PRODUCE";
  /** The offer request (PURCHASE), trade request (TRADE) or order piece (PIECE). */
  id: string;
  product: string;
  unit: string;
  quantity: number;
  unitPrice: number | null;
  supplierName: string;
  date: string;
  status: "ACCEPTED" | "PENDING" | "CONFIRMED" | "AGREED";
  orderId: string | null;
  orderBuyer: string | null;
  /** SUPPLY: the stock demand it's for. */
  demandId: string | null;
  demandLabel: string | null;
  /** PRODUCE: where the crop is. */
  cropStatus: "PLANNED" | "PLANTED" | "GROWING" | null;
  notes: string | null;
}

export interface ReceiveStockResult {
  lotId: string | null;
  lotCode: string | null;
  /** A piece received into stock: how much of its lot went to its order. */
  assigned: number;
}

/** Which of the seller's lots would cover (part of) an order. */
export interface OrderStockPlan {
  requested: number;
  covered: number;
  shortfall: number;
  available: number;
  /** What the order still has nothing assigned for. */
  open: number;
  lines: { lot: StockLot; take: number }[];
  /** Every usable lot of the product, smallest first. */
  usable: StockLot[];
  awaitingInspectionLots: number;
  expiredLots: number;
}

// ---- Traders (sellers) ----

export type TraderRelation = "SUPPLIER" | "BUYER" | "BOTH" | "NONE";

/** Deals one way with a trader: how many, and LKR over the ones with a known price. */
export interface TraderDeals {
  deals: number;
  amount: number;
  amountIncomplete: boolean;
}

/** Someone the user buys stock from or sells stock to. */
export interface Trader {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  location: string | null;
  notes: string | null;
  /** The AgriSync user, when it is one. */
  userId: string | null;
  /** Set while they aren't on AgriSync yet: the placeholder shared by everyone who added their email. */
  placeholderId: string | null;
  role: Role | null;
  relation: TraderRelation;
  /** Stock bought from them. */
  bought: TraderDeals;
  /** Stock sold to them. */
  sold: TraderDeals;
  lastDealOn: string | null;
  createdAt: string;
}

/** Someone who can be added as a trader: an AgriSync user, or a placeholder someone added (not on AgriSync yet). */
export interface TraderMatch {
  kind: "USER" | "PLACEHOLDER";
  /** User id or placeholder id, for POST /api/traders/link. */
  id: string;
  name: string;
  email: string;
  role: "BUYER" | "SELLER" | "SUPPLIER" | null;
  location: string | null;
  /** The user's trader for them, when they're already in the list. */
  traderId: string | null;
}

// ---- Off-market requests (sellers) ----

export type TradeDirection = "SELL" | "BUY";
export type TradeRequestStatus = "PENDING" | "ACCEPTED" | "REJECTED" | "WITHDRAWN" | "CANCELLED";

/** An off-market request a seller tracks with one of their traders. */
export interface TradeRequest {
  id: string;
  direction: TradeDirection;
  trader: { id: string; name: string; phone: string | null };
  product: string;
  unit: string;
  quantity: number;
  unitPrice: number | null;
  date: string;
  notes: string | null;
  status: TradeRequestStatus;
  rejectReason: string | null;
  decidedAt: string | null;
  /** BUY: for the seller's own stock. */
  forStock: boolean;
  /** BUY: the order it's for, and who that order is for. */
  targetOrderId: string | null;
  targetOrderBuyer: string | null;
  /** BUY: the stock demand it's for, and the supply it became once accepted. */
  demandId: string | null;
  portionId: string | null;
  demandLabel: string | null;
  supplyId: string | null;
  /** BUY for a demand: added by hand as a supply (shown as Manual). Its status follows the supply. */
  fromSupply: boolean;
  /** The trader is an AgriSync user, who accepts or rejects it themselves. */
  traderOnAgriSync: boolean;
  /** The status of supplyId, when there is one. */
  supplyStatus: SupplyStatus | null;
  /** SELL, accepted: the order it became. */
  orderId: string | null;
  /** BUY for an order, accepted: the piece it became. */
  pieceId: string | null;
  /** BUY for stock: when received, and the lot's code. */
  receivedAt: string | null;
  lotCode: string | null;
  createdAt: string;
}

/** Current weather at one of your locations, or where you are now (`id` null). From GET /api/weather/summary. */
export interface WeatherSpot {
  id: string | null;
  name: string;
  isDefault: boolean;
  latitude: number;
  longitude: number;
  now: {
    condition: string | null;
    description: string | null;
    iconUri: string | null;
    isDaytime: boolean | null;
    temperature: number | null;
    feelsLike: number | null;
    humidity: number | null;
    rainChance: number | null;
    windKph: number | null;
    windDirection: string | null;
  } | null;
}

export interface WeatherSummary {
  fetchedAt: string;
  current: WeatherSpot | null;
  locations: WeatherSpot[];
}

/** A manual request another AgriSync user sent you (you're their trader). `side` is from your point of view. */
export interface ReceivedTradeRequest {
  id: string;
  from: { id: string; firstName: string; lastName: string; role: Role };
  side: "BUYING" | "SELLING";
  product: string;
  unit: string;
  quantity: number;
  unitPrice: number | null;
  date: string;
  notes: string | null;
  status: TradeRequestStatus;
  rejectReason: string | null;
  decidedAt: string | null;
  createdAt: string;
}

/** Where a supplier's crop is. HARVESTED: it became a stock lot. */
export type ProducePlanStatus = "PLANNED" | "PLANTED" | "GROWING" | "HARVESTED" | "FAILED";

/** A supplier's plan to grow a product, and where the crop is now. */
export interface ProducePlan {
  id: string;
  productId: string | null;
  product: string;
  category: string | null;
  unit: string;
  expectedQuantity: number;
  plantingDate: string | null;
  harvestFrom: string;
  harvestUntil: string | null;
  location: string | null;
  /** The listed land it grows on, when it was planned by accepting a request for that land. */
  farmLandId?: string | null;
  notes: string | null;
  status: ProducePlanStatus;
  statusNote: string | null;
  statusUpdatedAt: string | null;
  harvestedQuantity: number | null;
  harvestedAt: string | null;
  /** The stock lot its harvest became. */
  lot: { id: string; code: string } | null;
  /** How much of the harvest buyers and sellers already committed to. */
  committed: number;
  /** Deals on this crop are at risk. */
  risk: PlanRisk | null;
  /** Market posts made from it. */
  offers: { id: string; status: ProduceOfferStatus; quantity: number; unitPrice: number; available: number; taken: number; pendingRequests: number }[];
  createdAt: string;
  updatedAt: string;
}

/** One product's produce plans at a glance, in its unit (GET /api/produce-plans/insights). */
export interface ProduceProductInsight {
  product: string;
  unit: string;
  plans: number;
  /** Plans still to harvest (planned, planted or growing). */
  growing: number;
  harvested: number;
  failed: number;
  atRisk: number;
  /** Expected quantity of the plans still to harvest, and how much of it is committed or not. */
  expected: number;
  committed: number;
  uncommitted: number;
  /** Still available on open market posts made from these plans. */
  onMarket: number;
  harvestedQuantity: number;
  /** Harvested as a % of what those plans expected; null before any harvest. */
  yieldPct: number | null;
  nextHarvest: string | null;
}

/** A supplier's produce at a glance, worked out by the backend from their plans. */
export interface ProduceInsights {
  products: ProduceProductInsight[];
  statuses: Record<ProducePlanStatus, number>;
  /** The next 8 weeks (from today): what comes to harvest each week. */
  outlook: { weekStart: string; items: { product: string; unit: string; expected: number; committed: number }[] }[];
}

/** A place the user saved on the map. Exactly one is the default once they have any. */
/** Which side of the market a location's owner is on. Suppliers sell, so they count as sellers. */
export type MarketSide = "BUYER" | "SELLER";

/** A saved location somewhere in the market (GET /api/locations/market): no owner details, coordinates rounded to ~1 km. */
export interface MarketLocation {
  side: MarketSide;
  city: string | null;
  district: string | null;
  province: string | null;
  latitude: number;
  longitude: number;
}

/** A saved location of one of your traders who is an AgriSync user (GET /api/locations/traders). */
export interface TraderLocation extends MarketLocation {
  traderId: string;
  /** The name in your traders list. */
  traderName: string;
}

/** Current conditions from GET /api/weather (metric). `iconUri` has no extension: add ".svg" or "_dark.svg". */
export interface WeatherNow {
  condition: string | null;
  description: string | null;
  iconUri: string | null;
  isDaytime: boolean | null;
  temperature: number | null;
  feelsLike: number | null;
  humidity: number | null;
  rainChance: number | null;
  windKph: number | null;
  windDirection: string | null;
}

/** One forecast day (local date YYYY-MM-DD). */
export interface WeatherDay {
  date: string;
  condition: string | null;
  description: string | null;
  iconUri: string | null;
  maxTemp: number | null;
  minTemp: number | null;
  rainChance: number | null;
  rainMm: number | null;
  humidity: number | null;
  windKph: number | null;
}

/** Weather at one place: key is "lat,lng" rounded to 2 decimals (mine, traders) or "district:<name>" (market). */
export interface WeatherPoint {
  key: string;
  label: string;
  latitude: number;
  longitude: number;
  now: WeatherNow | null;
  days: WeatherDay[];
}

export interface WeatherResponse {
  fetchedAt: string;
  points: WeatherPoint[];
}

export type FloodSeverity = "EXTREME" | "SEVERE" | "ABOVE_NORMAL" | "NO_FLOODING" | "UNKNOWN";
export type FloodTrend = "RISE" | "FALL" | "NO_CHANGE";

/** Latest flood status at the river gauge nearest a place (GET /api/floods). */
export interface FloodStatus {
  severity: FloodSeverity;
  trend: FloodTrend | null;
  changeMinM: number | null;
  changeMaxM: number | null;
  forecastStart: string | null;
  forecastEnd: string | null;
  issuedAt: string | null;
  gaugeId: string;
  river: string | null;
  siteName: string | null;
  distanceKm: number;
}

export interface FloodPoint {
  /** Same keys as WeatherPoint. */
  key: string;
  label: string;
  latitude: number;
  longitude: number;
  /** Null when no forecast gauge is within 25 km. */
  status: FloodStatus | null;
  /** Predicted severity per local date, when the gauge's forecast and thresholds are available. */
  days: { date: string; severity: FloodSeverity }[];
}

/** A gauge in Sri Lanka with a flood warning. */
export interface FloodAlert {
  gaugeId: string;
  latitude: number;
  longitude: number;
  severity: FloodSeverity;
  trend: FloodTrend | null;
  river: string | null;
  siteName: string | null;
  forecastEnd: string | null;
}

export interface FloodResponse {
  fetchedAt: string;
  points: FloodPoint[];
  alerts: FloodAlert[];
}

export interface UserLocation {
  id: string;
  name: string;
  /** The formatted address (Google's, or built from the parts). */
  address: string;
  /** Null only on locations saved before address parts existed. */
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  district: string | null;
  province: string | null;
  country: string;
  latitude: number;
  longitude: number;
  placeId: string | null;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

/** MCP server page (avatar menu → MCP server). Mirrors McpInfo / McpAccess in docs/openapi.yaml. */
export interface McpTool {
  name: string;
  title: string;
  description: string;
  /** The Insights tab the same data appears on. */
  tab: string;
}

export interface McpInfo {
  /** The URL to give an AI tool. */
  url: string;
  scope: string;
  tools: McpTool[];
}

export interface McpToken {
  id: string;
  name: string;
  /** Start of the token, to tell tokens apart. */
  prefix: string;
  scope: string;
  createdAt: string;
  lastUsedAt: string | null;
  /** Null: never expires. */
  expiresAt: string | null;
  expired: boolean;
}

/** Returned once, when the token is created. */
export interface CreatedMcpToken extends McpToken {
  token: string;
}

/** An AI tool connected with OAuth. */
export interface McpConnection {
  clientId: string;
  name: string;
  redirectHosts: string[];
  scope: string;
  connectedAt: string;
  lastUsedAt: string | null;
}

export interface McpAccess {
  tokens: McpToken[];
  connections: McpConnection[];
}

/** A data tab and whether any AI may read it (MCP server page → AI data access). Mirrors AiDataSourceAccess. */
export interface AiDataSourceAccess {
  key: string;
  label: string;
  description: string;
  /** The insights (MCP) tools that read this tab's data. */
  tools: string[];
  /** False: no AI (connected AI tools, the assistant, AI chat, briefs) may read it. */
  enabled: boolean;
}

export interface AiDataAccess {
  sources: AiDataSourceAccess[];
}

/** What the OAuth consent page shows. */
export interface OAuthConsent {
  clientName: string;
  redirectHost: string;
  scopes: string[];
}

export type FarmLandStatus = "DRAFT" | "OPEN" | "CLOSED";
export const AREA_UNITS = ["acre", "perch", "hectare"] as const;

/** Empty land a supplier listed for others to request a crop on (GET /api/farm-lands, /api/farm-lands/mine). */
export interface FarmLand {
  id: string;
  posterId: string;
  postedBy: { firstName: string; lastName: string };
  name: string;
  location: string;
  userLocationId: string | null;
  district: string | null;
  area: number;
  areaUnit: string;
  soilType: string | null;
  waterSource: string | null;
  suitableCrops: string[];
  availableFrom: string;
  availableUntil: string | null;
  notes: string | null;
  status: FarmLandStatus;
  visibleTo: MarketRole[];
  /** The farmer's own lands only. */
  pendingRequests: number;
  plans: { id: string; product: string; unit: string; expectedQuantity: number; status: ProducePlanStatus; harvestFrom: string }[];
  createdAt: string;
  updatedAt: string;
}

export type LandRequestStatus = "PENDING" | "ACCEPTED" | "REJECTED" | "WITHDRAWN" | "CANCELLED";

/** A request to grow a crop on listed land (GET /api/land-requests, /api/land-requests/mine). */
export interface LandRequest {
  id: string;
  status: LandRequestStatus;
  landId: string | null;
  landName: string;
  requesterId: string;
  requester: { firstName: string; lastName: string };
  requesterRole: MarketRole;
  poster: { firstName: string; lastName: string };
  product: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  neededBy: string;
  notes: string | null;
  purpose: "DEMAND" | "ORDER" | "STOCK";
  demandId: string | null;
  portionId: string | null;
  orderId: string | null;
  rejectReason: string | null;
  producePlanId: string | null;
  planStatus: ProducePlanStatus | null;
  harvestFrom: string | null;
  offerRequestId: string | null;
  dealOrderId: string | null;
  planRisk: PlanRisk | null;
  decidedAt: string | null;
  createdAt: string;
}
