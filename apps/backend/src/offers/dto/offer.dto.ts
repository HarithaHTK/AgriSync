import { ApiProperty, ApiPropertyOptional, ApiSchema, OmitType, PartialType } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsBoolean, IsDateString, IsIn, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from "class-validator";
import { CONSUMPTION_UNITS } from "../../consumption/dto/consumption.dto.js";
import { IsVisibleTo, MARKET_ROLES, type MarketRoleName } from "../../common/visible-to.js";
import { MARKET_SECTIONS, type MarketSection } from "../market-section.js";
import { ORDER_PIECE_STATUSES, type OrderPieceStatusName } from "../../orders/dto/order.dto.js";

/** Crop statuses (mirrors PRODUCE_PLAN_STATUSES; declared here to avoid a circular import with the plans DTOs). */
const CROP_STATUSES = ["PLANNED", "PLANTED", "GROWING", "HARVESTED", "FAILED"] as const;
export const PLAN_RISKS = ["FAILED", "SHORTFALL"] as const;
export type PlanRiskName = (typeof PLAN_RISKS)[number];
export const OFFER_AVAILABILITIES = ["now", "upcoming"] as const;

/** DRAFT: saved in My produce, not on the market yet. OPEN: on the market. CLOSED: closed or nothing left. */
export const PRODUCE_OFFER_STATUSES = ["DRAFT", "OPEN", "CLOSED"] as const;
export type ProduceOfferStatusName = (typeof PRODUCE_OFFER_STATUSES)[number];
/** What a poster sets (OPEN adds a draft to the market or reopens it) and what the market can be filtered by. */
export const MARKET_OFFER_STATUSES = ["OPEN", "CLOSED"] as const satisfies readonly ProduceOfferStatusName[];
export type MarketOfferStatusName = (typeof MARKET_OFFER_STATUSES)[number];

export const OFFER_REQUEST_STATUSES = ["PENDING", "ACCEPTED", "REJECTED", "WITHDRAWN", "CANCELLED"] as const;
export type OfferRequestStatusName = (typeof OFFER_REQUEST_STATUSES)[number];

const POSTER_ROLES = ["BUYER", "SELLER", "SUPPLIER"] as const;
export type OfferPosterRole = (typeof POSTER_ROLES)[number];
const REQUESTER_ROLES = ["BUYER", "SELLER", "SUPPLIER"] as const;
export type OfferRequesterRole = (typeof REQUESTER_ROLES)[number];
/** What a request is for: a buyer's demand, a seller's order, or a seller's own stock. */
const REQUEST_PURPOSES = ["DEMAND", "ORDER", "STOCK"] as const;
export type OfferRequestPurpose = (typeof REQUEST_PURPOSES)[number];

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({
  name: "RetargetOfferRequestRequest",
  description:
    "Change what a pending request is for. Sellers: one of your orders (orderId), stock demands (demandId, portionId " +
    "for portions) or your stock (forStock). Buyers: another of your demands.",
})
export class RetargetOfferRequestDto {
  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID("all", { message: "Choose one of your orders." })
  orderId?: string;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID("all", { message: "Choose one of your demands." })
  demandId?: string;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID("all", { message: "Choose one of the demand's portions." })
  portionId?: string;

  @ApiPropertyOptional({ description: "Sellers: for your own stock." })
  @IsOptional()
  @IsBoolean({ message: "forStock must be true or false." })
  forStock?: boolean;
}

@ApiSchema({
  name: "LinkOfferRequestRequest",
  description:
    "Link an accepted purchase for your stock that hasn't been received yet to one of your orders (it becomes a supplier " +
    "piece of it) or stock demands (it becomes a supply on it). Exactly one of orderId / demandId.",
})
export class LinkOfferRequestDto {
  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID("all", { message: "Choose one of your orders." })
  orderId?: string;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID("all", { message: "Choose one of your demands." })
  demandId?: string;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID("all", { message: "Choose one of the demand's portions." })
  portionId?: string;
}

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({ name: "CreateProduceOfferRequest", description: "Produce you have and want to sell." })
export class CreateProduceOfferDto {
  @ApiProperty({ example: "Tomatoes", maxLength: 100 })
  @MaxLength(100, { message: "Product can be at most 100 characters." })
  @MinLength(1, { message: "Enter the product." })
  @IsString({ message: "Enter the product." })
  @Transform(trim)
  product: string;

  @ApiPropertyOptional({ example: "Vegetables", maxLength: 60 })
  @IsOptional()
  @MaxLength(60, { message: "Category can be at most 60 characters." })
  @IsString({ message: "Category must be text." })
  @Transform(trim)
  category?: string;

  @ApiProperty({ enum: CONSUMPTION_UNITS, example: "kg", description: "Requests must use the same unit." })
  @IsIn(CONSUMPTION_UNITS, { message: `Unit must be one of: ${CONSUMPTION_UNITS.join(", ")}.` })
  unit: string;

  @ApiProperty({ example: 500, description: "How much you have (up to 3 decimals)." })
  @Max(999_999_999, { message: "Quantity is too large." })
  @Min(0.001, { message: "Quantity must be more than 0." })
  @IsNumber({ maxDecimalPlaces: 3 }, { message: "Enter the quantity (up to 3 decimals)." })
  quantity: number;

  @ApiProperty({ example: 180, description: "Your price in LKR per unit (up to 2 decimals)." })
  @Max(9_999_999_999, { message: "Unit price is too large." })
  @Min(0, { message: "Unit price can't be negative." })
  @IsNumber({ maxDecimalPlaces: 2 }, { message: "Enter your unit price (up to 2 decimals)." })
  unitPrice: number;

  @ApiProperty({ example: "2026-12-03", description: "First day it can be delivered (YYYY-MM-DD)." })
  @IsDateString({ strict: true }, { message: "Choose a valid available-from date." })
  @Matches(DATE, { message: "Choose a valid available-from date." })
  availableFrom: string;

  @ApiPropertyOptional({
    example: "2026-12-20",
    nullable: true,
    type: String,
    description: "Last day it's available (YYYY-MM-DD); after it, the offer can't be requested. Send null to clear.",
  })
  @IsOptional()
  @IsDateString({ strict: true }, { message: "Choose a valid available-until date." })
  @Matches(DATE, { message: "Choose a valid available-until date." })
  availableUntil?: string | null;

  @ApiPropertyOptional({ example: "Dambulla", maxLength: 100 })
  @IsOptional()
  @MaxLength(100, { message: "Location can be at most 100 characters." })
  @IsString({ message: "Location must be text." })
  @Transform(trim)
  location?: string;

  @ApiPropertyOptional({ example: "Grade A, harvested this week", maxLength: 500 })
  @IsOptional()
  @MaxLength(500, { message: "Notes can be at most 500 characters." })
  @IsString({ message: "Notes must be text." })
  @Transform(trim)
  notes?: string;

  @ApiPropertyOptional({
    format: "uuid",
    description:
      "Sellers and suppliers: one of your accepted stock requests (bought for your own stock) that you haven't listed yet. Links the " +
      "new offer to it; same unit, and the quantity can't be more than you bought.",
  })
  @IsOptional()
  @IsUUID("all", { message: "Choose one of your stock purchases." })
  fromRequestId?: string;

  @ApiPropertyOptional({
    format: "uuid",
    description:
      "Suppliers: one of your produce plans that isn't harvested or failed, to sell it before it's harvested. Same unit, and " +
      "the quantity can't be more than you expect to grow.",
  })
  @IsOptional()
  @IsUUID("all", { message: "Choose one of your produce plans." })
  producePlanId?: string;
}

@ApiSchema({
  name: "UpdateProduceOfferRequest",
  description:
    "Fields to change; omitted fields stay as they are. Quantity can't go below what's already taken. OPEN adds a draft " +
    "to the market, or puts a closed offer back if something is still available; CLOSED takes it off the market and " +
    "cancels pending requests.",
})
export class UpdateProduceOfferDto extends PartialType(OmitType(CreateProduceOfferDto, ["fromRequestId", "producePlanId"] as const)) {
  @ApiPropertyOptional({ enum: MARKET_OFFER_STATUSES, enumName: "MarketOfferStatus" })
  @IsOptional()
  @IsIn(MARKET_OFFER_STATUSES, { message: "status must be OPEN or CLOSED." })
  status?: MarketOfferStatusName;

  @ApiPropertyOptional({
    enum: MARKET_ROLES,
    enumName: "MarketRole",
    isArray: true,
    description:
      "Who sees it on the market, any mix. Sent with status OPEN to add a draft (default: everyone), or alone to change " +
      "who sees it; unticking a role cancels its pending requests.",
  })
  @IsOptional()
  @IsVisibleTo()
  visibleTo?: MarketRoleName[];
}

@ApiSchema({ name: "ListProduceOffersQuery" })
export class ListProduceOffersQueryDto {
  @ApiPropertyOptional({ enum: MARKET_OFFER_STATUSES, enumName: "MarketOfferStatus" })
  @IsOptional()
  @IsIn(MARKET_OFFER_STATUSES, { message: "status must be OPEN or CLOSED." })
  status?: MarketOfferStatusName;

  @ApiPropertyOptional({
    enum: OFFER_AVAILABILITIES,
    description: "now: produce on hand to buy today. upcoming: crops not harvested yet, or produce available from a later day.",
  })
  @IsOptional()
  @IsIn(OFFER_AVAILABILITIES, { message: "availability must be now or upcoming." })
  availability?: (typeof OFFER_AVAILABILITIES)[number];
}

@ApiSchema({
  name: "SendOfferRequestRequest",
  description:
    "A buyer's request for part of an offer against one of their demands, or a seller's against one of their orders " +
    "or for their own stock (no orderId).",
})
export class SendOfferRequestDto {
  @ApiProperty({ format: "uuid", description: "An open offer from the market (see /api/offers)." })
  @IsUUID("all", { message: "Choose an offer from the market." })
  offerId: string;

  @ApiPropertyOptional({ format: "uuid", description: "Buyers (required): one of your demands, in the offer's unit." })
  @IsOptional()
  @IsUUID("all", { message: "Choose one of your demands." })
  demandId?: string;

  @ApiPropertyOptional({ format: "uuid", description: "Buyers, required when the demand is filled in portions: one of its portions." })
  @IsOptional()
  @IsUUID("all", { message: "Choose one of the demand's portions." })
  portionId?: string;

  @ApiPropertyOptional({
    format: "uuid",
    description: "Sellers and suppliers: one of your open orders, in the offer's unit. Leave it out to buy for your own stock.",
  })
  @IsOptional()
  @IsUUID("all", { message: "Choose one of your orders." })
  orderId?: string;

  @ApiProperty({ example: 30, description: "Up to what the offer has available and what your demand (or order) still needs." })
  @Max(999_999_999, { message: "Quantity is too large." })
  @Min(0.001, { message: "Quantity must be more than 0." })
  @IsNumber({ maxDecimalPlaces: 3 }, { message: "Enter the quantity (up to 3 decimals)." })
  quantity: number;

  @ApiProperty({ example: "2026-12-04", description: "Day you want it delivered (YYYY-MM-DD); the poster decides." })
  @IsDateString({ strict: true }, { message: "Choose a valid delivery date." })
  @Matches(DATE, { message: "Choose a valid delivery date." })
  date: string;

  @ApiPropertyOptional({ example: "Please deliver to the Kandy store", maxLength: 500 })
  @IsOptional()
  @MaxLength(500, { message: "Notes can be at most 500 characters." })
  @IsString({ message: "Notes must be text." })
  @Transform(trim)
  notes?: string;
}

@ApiSchema({ name: "RejectOfferRequestRequest" })
export class RejectOfferRequestDto {
  @ApiPropertyOptional({ example: "Already promised to another buyer", maxLength: 300, description: "Shown to the requester." })
  @IsOptional()
  @MaxLength(300, { message: "The reason can be at most 300 characters." })
  @IsString({ message: "The reason must be text." })
  @Transform(trim)
  reason?: string;
}

@ApiSchema({ name: "OfferParty" })
export class OfferPartyDto {
  @ApiProperty({ example: "Nimal" })
  firstName: string;

  @ApiProperty({ example: "Perera" })
  lastName: string;
}

@ApiSchema({
  name: "OfferRequest",
  description:
    "A request for part of a produce offer. `requester` is a buyer (against a demand) or a seller or supplier (against " +
    "an order, or for their own stock); `poster` is who decides. Accepting it creates the deal: a PENDING supply on the buyer's " +
    "demand and an order for the poster, a confirmed piece on the seller's order, or stock the seller can list as their own.",
})
export class OfferRequestDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ enum: OFFER_REQUEST_STATUSES, enumName: "OfferRequestStatus" })
  status: OfferRequestStatusName;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "Null once the offer was deleted." })
  offerId: string | null;

  @ApiProperty({ enum: PRODUCE_OFFER_STATUSES, enumName: "ProduceOfferStatus", nullable: true })
  offerStatus: ProduceOfferStatusName | null;

  @ApiProperty({ format: "uuid", description: "The requester's user id (buyers can look sellers up at /api/traders/sellers/{id})." })
  requesterId: string;

  @ApiProperty({ type: OfferPartyDto })
  requester: OfferPartyDto;

  @ApiProperty({ enum: REQUESTER_ROLES, enumName: "OfferRequesterRole" })
  requesterRole: OfferRequesterRole;

  @ApiProperty({ type: OfferPartyDto, description: "The offer's poster, who decides." })
  poster: OfferPartyDto;

  @ApiProperty({ enum: POSTER_ROLES, enumName: "OfferPosterRole" })
  posterRole: OfferPosterRole;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "Buyer requests: the demand (null once deleted)." })
  demandId: string | null;

  @ApiProperty({ format: "uuid", nullable: true, type: String })
  portionId: string | null;

  @ApiProperty({ format: "date", nullable: true, type: String, description: "Day the portion is needed by." })
  portionDueDate: string | null;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "Seller requests: the seller's order." })
  orderId: string | null;

  @ApiProperty({ enum: REQUEST_PURPOSES, enumName: "OfferRequestPurpose", description: "A buyer's demand, a seller's order, or a seller's own stock." })
  purpose: OfferRequestPurpose;

  @ApiProperty({ format: "date-time", nullable: true, type: String, description: "Sellers' stock purchases: when received into stock." })
  receivedAt: string | null;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "Stock requests: the offer the seller listed this stock in, once they did." })
  stockOfferId: string | null;

  @ApiProperty({ example: "Tomatoes" })
  product: string;

  @ApiProperty({ example: "kg" })
  unit: string;

  @ApiProperty({ example: 30 })
  quantity: number;

  @ApiProperty({ example: 180, description: "The offer's price when requested, LKR per unit." })
  unitPrice: number;

  @ApiProperty({ format: "date", description: "Day the requester wants it." })
  date: string;

  @ApiProperty({ nullable: true, type: String })
  notes: string | null;

  @ApiProperty({ nullable: true, type: String })
  rejectReason: string | null;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "The accepted deal (a supply request), once accepted." })
  supplyRequestId: string | null;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "Buyer deals: the poster's order, once accepted." })
  dealOrderId: string | null;

  @ApiProperty({
    enum: ORDER_PIECE_STATUSES,
    enumName: "OrderPieceStatus",
    nullable: true,
    description: "Seller order requests: the supplier piece's status on the seller's order, once accepted.",
  })
  pieceStatus: OrderPieceStatusName | null;

  @ApiProperty({
    description:
      "Poster view, pending requests only: the offer no longer has this much available (accepting would fail). Always false for requesters.",
  })
  exceedsAvailable: boolean;

  @ApiProperty({
    enum: PLAN_RISKS,
    nullable: true,
    description:
      "Requests on a crop sold before harvest: FAILED when the crop failed, SHORTFALL when it was harvested short of what was committed. Both sides should cancel or source elsewhere.",
  })
  planRisk: PlanRiskName | null;

  @ApiProperty({ format: "date-time", nullable: true, type: String })
  decidedAt: string | null;

  @ApiProperty({ format: "date-time" })
  createdAt: string;
}

@ApiSchema({ name: "OfferFromLot", description: "The stock lot an offer was posted from." })
export class OfferFromLotDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ example: "LOT-261203-7KQ4MD" }) code: string;
}

@ApiSchema({ name: "OfferPlan", description: "The crop an offer sells before it's harvested." })
export class OfferPlanDto {
  @ApiProperty({ enum: CROP_STATUSES }) status: (typeof CROP_STATUSES)[number];
  @ApiProperty({ format: "date" }) harvestFrom: string;
  @ApiProperty({ format: "date", type: String, nullable: true }) harvestUntil: string | null;
  @ApiProperty() expectedQuantity: number;
}

@ApiSchema({
  name: "ProduceOffer",
  description:
    "Produce a seller or supplier has published to the market. Buyers, sellers and suppliers can request others' offers. Available drops as the poster accepts requests and the offer closes when nothing is left.",
})
export class ProduceOfferDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ format: "uuid", description: "The poster's user id (buyers can look sellers up at /api/traders/sellers/{id})." })
  posterId: string;

  @ApiProperty({ type: OfferPartyDto, description: "The seller or supplier who posted it (name only)." })
  postedBy: OfferPartyDto;

  @ApiProperty({ enum: POSTER_ROLES, enumName: "OfferPosterRole" })
  posterRole: OfferPosterRole;

  @ApiProperty({
    enum: MARKET_SECTIONS,
    enumName: "OfferMarketSection",
    description:
      "Which Market tab it's on. STOCK: produce on hand (buyers' and sellers' posts, and suppliers' posts backed by a " +
      "stock lot, incl. a crop's post that moved into its lot at harvest). PRODUCED: a supplier's crop not in stock yet.",
  })
  section: MarketSection;

  @ApiProperty({ example: "Tomatoes" })
  product: string;

  @ApiProperty({ nullable: true, type: String, example: "Vegetables" })
  category: string | null;

  @ApiProperty({ example: "kg" })
  unit: string;

  @ApiProperty({ example: 500 })
  quantity: number;

  @ApiProperty({ example: 180, description: "LKR per unit." })
  unitPrice: number;

  @ApiProperty({ format: "date", example: "2026-12-03" })
  availableFrom: string;

  @ApiProperty({ format: "date", nullable: true, type: String })
  availableUntil: string | null;

  @ApiProperty({ nullable: true, type: String, example: "Dambulla" })
  location: string | null;

  @ApiProperty({ nullable: true, type: String })
  notes: string | null;

  @ApiProperty({ example: 120, description: "Quantity in accepted requests (whose order or piece isn't cancelled)." })
  taken: number;

  @ApiProperty({ example: 380, description: "What can still be requested: quantity − taken." })
  available: number;

  @ApiProperty({ enum: PRODUCE_OFFER_STATUSES, enumName: "ProduceOfferStatus" })
  status: ProduceOfferStatusName;

  @ApiProperty({ enum: MARKET_ROLES, enumName: "MarketRole", isArray: true, description: "Who sees it on the market. Empty for drafts." })
  visibleTo: MarketRoleName[];

  @ApiProperty({ description: "True when the available-until day has passed; it can't be requested any more." })
  expired: boolean;

  @ApiProperty({ example: 2, description: "Pending requests on it (poster view; 0 in the market)." })
  pendingRequests: number;

  @ApiProperty({ type: [OfferRequestDto], description: "Poster view (/mine): every request on it, newest first. Empty in the market." })
  requests: OfferRequestDto[];

  @ApiProperty({
    type: () => OfferFromLotDto,
    nullable: true,
    description:
      "Poster view (/mine): the stock lot it was posted from (its quantity was set aside from the lot; take back what " +
      "doesn't sell with POST /stock/market/{id}/take-back). Null otherwise, and always in the market.",
  })
  fromLot: OfferFromLotDto | null;

  @ApiProperty({ format: "uuid", type: String, nullable: true, description: "The produce plan it's selling before harvest (suppliers), if any." })
  producePlanId: string | null;

  @ApiProperty({ type: () => OfferPlanDto, nullable: true, description: "The crop it sells before harvest: its status and harvest window." })
  plan: OfferPlanDto | null;

  @ApiProperty({ description: "Not on hand yet: a crop still in the ground, or produce available only from a later day." })
  upcoming: boolean;

  @ApiProperty({ format: "date-time", nullable: true, type: String })
  closedAt: string | null;

  @ApiProperty({ format: "date-time" })
  createdAt: string;

  @ApiProperty({ format: "date-time" })
  updatedAt: string;
}
