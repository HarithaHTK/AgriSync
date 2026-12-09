import { ApiProperty, ApiPropertyOptional, ApiSchema } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { CONSUMPTION_PERIODS, type ConsumptionPeriodName } from "../../consumption/dto/consumption.dto.js";
import { IsVisibleTo, MARKET_ROLES, type MarketRoleName } from "../../common/visible-to.js";
import { IsBoolean, IsIn, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested } from "class-validator";

export const STOCK_QUALITIES = ["EXCELLENT", "GOOD", "FAIR", "POOR"] as const;
export type StockQualityName = (typeof STOCK_QUALITIES)[number];
export const STOCK_RELEASE_KINDS = ["USED", "DISCARDED", "MARKET"] as const;
export type StockReleaseKindName = (typeof STOCK_RELEASE_KINDS)[number];
/**
 * Where a lot stands today. AWAITING_INSPECTION: no quality / best-before yet, so it isn't allocated. FRESH / EXPIRING
 * (best-before within 2 days) / EXTRA (its extra-from day is reached: sell it on the market until best-before) /
 * EXPIRED (best-before passed) / DEPLETED (nothing left).
 */
export const STOCK_LOT_STATES = ["AWAITING_INSPECTION", "FRESH", "EXPIRING", "EXTRA", "EXPIRED", "DEPLETED"] as const;
export type StockLotStateName = (typeof STOCK_LOT_STATES)[number];
/** IN_STOCK: lots with something left (expired ones included, so they can be discarded). HISTORY: emptied lots. */
export const STOCK_LOT_VIEWS = ["IN_STOCK", "HISTORY"] as const;
export type StockLotViewName = (typeof STOCK_LOT_VIEWS)[number];

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

@ApiSchema({ name: "StockRelease", description: "Stock taken out of a lot." })
export class StockReleaseDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ enum: STOCK_RELEASE_KINDS }) kind: StockReleaseKindName;
  @ApiProperty({ example: 20 }) quantity: number;
  @ApiProperty({ type: String, nullable: true }) reason: string | null;
  @ApiProperty({ format: "date-time" }) releasedAt: string;
}

@ApiSchema({
  name: "StockLot",
  description:
    "A batch of your stock: a buyer's delivered supply, or a seller's received purchase or order piece. Mark the physical stock with its code.",
})
export class StockLotDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ example: "LOT-261203-7KQ4MD", description: "Unique code to mark the physical stock with." }) code: string;
  @ApiProperty({ format: "uuid", type: String, nullable: true, description: "Buyers: the delivered supply this lot came from." })
  supplyId: string | null;
  @ApiProperty({ format: "uuid", type: String, nullable: true, description: "Sellers: the stock purchase (offer request) this lot came from." })
  offerRequestId: string | null;
  @ApiProperty({ format: "uuid", type: String, nullable: true, description: "Sellers: the order piece received into stock as this lot." })
  pieceId: string | null;
  @ApiProperty({ description: "Buyers: added by hand on My stocks (not from a delivery)." }) manual: boolean;
  @ApiProperty({ format: "uuid", type: String, nullable: true }) productId: string | null;
  @ApiProperty({ example: "Tomatoes" }) product: string;
  @ApiProperty({ type: String, nullable: true, example: "Vegetables" }) category: string | null;
  @ApiProperty({ example: "kg" }) unit: string;
  @ApiProperty({ example: "Green Farm" }) supplierName: string;
  @ApiProperty({ example: 100, description: "How much was delivered." }) quantity: number;
  @ApiProperty({ example: 80, description: "How much is left." }) remaining: number;
  @ApiProperty({ format: "date", description: "The day it came into stock." }) stockedAt: string;
  @ApiProperty({ enum: STOCK_QUALITIES, nullable: true, description: "Quality when stocked." }) quality: StockQualityName | null;
  @ApiProperty({ format: "date", type: String, nullable: true, description: "Last day it's expected to stay in good quality." })
  bestBefore: string | null;
  @ApiProperty({ format: "date", type: String, nullable: true, description: "From this day it counts as extra stock to sell on the market." })
  sellFrom: string | null;
  @ApiProperty({ description: "Set aside for market posts and not sold yet (not part of remaining)." }) onMarket: number;
  @ApiProperty({ type: Number, nullable: true, description: "Days until best-before (negative once passed)." })
  daysLeft: number | null;
  @ApiProperty({ enum: STOCK_LOT_STATES }) state: StockLotStateName;
  @ApiProperty({ type: String, nullable: true }) inspectedBy: string | null;
  @ApiProperty({ format: "date-time", type: String, nullable: true }) inspectedAt: string | null;
  @ApiProperty({ type: String, nullable: true }) storageLocation: string | null;
  @ApiProperty({ type: Number, nullable: true, description: "Storage temperature at inspection (°C)." }) temperatureC: number | null;
  @ApiProperty({ type: Number, nullable: true, description: "Moisture at inspection (%)." }) moisturePct: number | null;
  @ApiProperty({ type: String, nullable: true }) notes: string | null;
  @ApiProperty({ type: [StockReleaseDto], description: "Newest first." }) releases: StockReleaseDto[];
  @ApiProperty({ format: "date-time" }) createdAt: string;
}

@ApiSchema({ name: "ListStockLotsQuery" })
export class ListStockLotsQueryDto {
  @ApiPropertyOptional({ enum: STOCK_LOT_VIEWS, default: "IN_STOCK" })
  @IsOptional()
  @IsIn(STOCK_LOT_VIEWS, { message: `View must be one of: ${STOCK_LOT_VIEWS.join(", ")}.` })
  view?: StockLotViewName;
}

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({
  name: "InspectStockLotRequest",
  description: "The quality checker's record of a lot. Quality and best-before make it available for allocation.",
})
export class InspectStockLotDto {
  @ApiProperty({ enum: STOCK_QUALITIES })
  @IsIn(STOCK_QUALITIES, { message: `Quality must be one of: ${STOCK_QUALITIES.join(", ")}.` })
  quality: StockQualityName;

  @ApiProperty({ format: "date", example: "2026-12-10", description: "Not before the day it was stocked." })
  @Matches(DATE, { message: "Choose the best-before date." })
  @IsString({ message: "Choose the best-before date." })
  bestBefore: string;

  @ApiPropertyOptional({
    format: "date",
    type: String,
    nullable: true,
    example: "2026-12-07",
    description: "Extra from: from this day the lot counts as extra stock you can sell on the market. Between the stocked day and best-before.",
  })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Matches(DATE, { message: "Choose the extra-from day." })
  @IsString({ message: "Choose the extra-from day." })
  sellFrom?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 100 })
  @IsOptional()
  @MaxLength(100, { message: "Inspector can be at most 100 characters." })
  @IsString({ message: "Inspector must be text." })
  @Transform(trim)
  inspectedBy?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 100, example: "Cold room 2" })
  @IsOptional()
  @MaxLength(100, { message: "Storage location can be at most 100 characters." })
  @IsString({ message: "Storage location must be text." })
  @Transform(trim)
  storageLocation?: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 4 })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Max(100, { message: "Temperature must be between -50 and 100 °C." })
  @Min(-50, { message: "Temperature must be between -50 and 100 °C." })
  @IsNumber({ maxDecimalPlaces: 1 }, { message: "Enter the temperature (up to 1 decimal)." })
  temperatureC?: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 12.5 })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Max(100, { message: "Moisture must be between 0 and 100%." })
  @Min(0, { message: "Moisture must be between 0 and 100%." })
  @IsNumber({ maxDecimalPlaces: 1 }, { message: "Enter the moisture (up to 1 decimal)." })
  moisturePct?: number | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 1000 })
  @IsOptional()
  @MaxLength(1000, { message: "Notes can be at most 1000 characters." })
  @IsString({ message: "Notes must be text." })
  @Transform(trim)
  notes?: string | null;
}

@ApiSchema({
  name: "AllocateStockRequest",
  description:
    "How much of a product you need. Choose it by productId (from /api/products) or by product name for supplies " +
    "on demands without a product. Lots that are inspected, still within best-before on the needed day and not empty are used, " +
    "earliest best-before first (ties: stocked first), so less goes to waste.",
})
export class AllocateStockDto {
  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID("all", { message: "Choose a product." })
  productId?: string;

  @ApiPropertyOptional({ example: "Tomatoes", description: "Used when productId is left out." })
  @ValidateIf((o: AllocateStockDto) => !o.productId)
  @MaxLength(100, { message: "Product can be at most 100 characters." })
  @MinLength(1, { message: "Choose a product." })
  @IsString({ message: "Choose a product." })
  @Transform(trim)
  product?: string;

  @ApiProperty({ example: 50 })
  @Max(999_999_999, { message: "Quantity is too large." })
  @Min(0.001, { message: "Quantity must be more than 0." })
  @IsNumber({ maxDecimalPlaces: 3 }, { message: "Enter how much you need (up to 3 decimals)." })
  quantity: number;

  @ApiPropertyOptional({
    format: "date",
    example: "2026-12-10",
    description: "The day it's needed (default today). A later day plans ahead: only lots still within best-before on that day are used.",
  })
  @IsOptional()
  @Matches(DATE, { message: "Choose the day it's needed." })
  @IsString({ message: "Choose the day it's needed." })
  date?: string;

  @ApiPropertyOptional({
    default: false,
    description:
      "Releasing only: when current stock can't cover the whole quantity, the release is refused unless this is true " +
      "(you confirmed releasing just what's available).",
  })
  @IsOptional()
  @IsBoolean({ message: "allowPartial must be true or false." })
  allowPartial?: boolean;

  @ApiPropertyOptional({ maxLength: 200, description: "What it's released for (only used when releasing)." })
  @IsOptional()
  @MaxLength(200, { message: "Reason can be at most 200 characters." })
  @IsString({ message: "Reason must be text." })
  @Transform(trim)
  reason?: string;
}

@ApiSchema({ name: "AllocationLine", description: "Take this much from this lot." })
export class AllocationLineDto {
  @ApiProperty({ type: StockLotDto }) lot: StockLotDto;
  @ApiProperty({ example: 20 }) take: number;
  @ApiProperty({ example: 0, description: "Left in the lot afterwards." }) remainingAfter: number;
}

@ApiSchema({ name: "AllocationSkipped", description: "Stock of this product that can't be allocated." })
export class AllocationSkippedDto {
  @ApiProperty() expiredLots: number;
  @ApiProperty() expiredQuantity: number;
  @ApiProperty() awaitingInspectionLots: number;
  @ApiProperty() awaitingInspectionQuantity: number;
}

@ApiSchema({ name: "AllocationIncomingSupply", description: "A pending or agreed supply of the product expected by the needed day." })
export class AllocationIncomingSupplyDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ format: "uuid", description: "The demand it supplies." }) demandId: string;
  @ApiProperty() supplierName: string;
  @ApiProperty({ format: "date" }) date: string;
  @ApiProperty() quantity: number;
  @ApiProperty({ enum: ["PENDING", "AGREED"] }) status: "PENDING" | "AGREED";
}

@ApiSchema({ name: "AllocationIncoming", description: "Supplies expected by the needed day; they can't be allocated until delivered and checked." })
export class AllocationIncomingDto {
  @ApiProperty() agreedSupplies: number;
  @ApiProperty() agreedQuantity: number;
  @ApiProperty() pendingSupplies: number;
  @ApiProperty() pendingQuantity: number;
  @ApiProperty({ type: [AllocationIncomingSupplyDto], description: "Soonest first." }) supplies: AllocationIncomingSupplyDto[];
}

@ApiSchema({ name: "AllocationDemandPost", description: "The demand's market post." })
export class AllocationDemandPostDto {
  @ApiProperty({ enum: ["OPEN", "CLOSED"] }) status: "OPEN" | "CLOSED";
  @ApiProperty({ enum: MARKET_ROLES, isArray: true }) visibleTo: MarketRoleName[];
}

@ApiSchema({
  name: "AllocationDemand",
  description: "An open demand for the product due by the needed day: period started by then, not over yet, not fully committed.",
})
export class AllocationDemandDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ enum: CONSUMPTION_PERIODS }) period: ConsumptionPeriodName;
  @ApiProperty({ format: "date" }) periodStart: string;
  @ApiProperty({ format: "date" }) periodEnd: string;
  @ApiProperty() quantity: number;
  @ApiProperty() supplied: number;
  @ApiProperty() agreed: number;
  @ApiProperty() pending: number;
  @ApiProperty({ description: "Still open: quantity not matched by any supply yet." }) open: number;
  @ApiProperty({ type: String, nullable: true }) notes: string | null;
  @ApiProperty({ type: AllocationDemandPostDto, nullable: true, description: "Null when it was never published." })
  post: AllocationDemandPostDto | null;
}

@ApiSchema({ name: "AllocationShortage", description: "How much of the shortfall is already being handled." })
export class AllocationShortageDto {
  @ApiProperty({ description: "Pending + agreed supplies expected by the needed day." }) expected: number;
  @ApiProperty({ description: "Still open on open demands (asked for, no supply yet)." }) askedFor: number;
  @ApiProperty({ description: "Shortfall not covered by either: max(0, shortfall − expected − askedFor)." }) uncovered: number;
}

@ApiSchema({ name: "AllocationPlan", description: "Which lots cover the need, in release order." })
export class AllocationPlanDto {
  @ApiProperty({ example: "Tomatoes" }) product: string;
  @ApiProperty({ type: String, nullable: true, example: "kg" }) unit: string | null;
  @ApiProperty({ format: "date", description: "The day it's needed; lots are checked against this day." }) neededOn: string;
  @ApiProperty({ example: 50 }) requested: number;
  @ApiProperty({ example: 50 }) covered: number;
  @ApiProperty({ example: 0 }) shortfall: number;
  @ApiProperty({ example: 120, description: "Usable stock before this allocation." }) available: number;
  @ApiProperty({ type: () => AllocationIncomingDto, description: "Supplies of this product expected by the needed day (not in stock yet)." })
  incoming: AllocationIncomingDto;
  @ApiProperty({ type: [AllocationDemandDto], description: "Open demands for the product due by the needed day." })
  demands: AllocationDemandDto[];
  @ApiProperty({ type: AllocationShortageDto }) shortage: AllocationShortageDto;
  @ApiProperty({ type: [AllocationLineDto] }) lines: AllocationLineDto[];
  @ApiProperty({ type: AllocationSkippedDto }) skipped: AllocationSkippedDto;
  @ApiProperty({ description: "True when the stock was released (POST /stock/allocate), false for a preview." }) released: boolean;
  @ApiProperty({ format: "uuid", type: String, nullable: true, description: "The saved release (see /stock/allocations); null for a preview." })
  allocationId: string | null;
  @ApiProperty({ type: String, nullable: true, example: "REL-261203-4T9KQB", description: "The release's code; null for a preview." })
  code: string | null;
}

@ApiSchema({ name: "DiscardStockRequest", description: "Throw away (part of) a lot, e.g. spoiled stock." })
export class DiscardStockDto {
  @ApiProperty({ example: 5 })
  @Max(999_999_999, { message: "Quantity is too large." })
  @Min(0.001, { message: "Quantity must be more than 0." })
  @IsNumber({ maxDecimalPlaces: 3 }, { message: "Enter how much to discard (up to 3 decimals)." })
  quantity: number;

  @ApiProperty({ maxLength: 200, example: "Spoiled" })
  @MaxLength(200, { message: "Reason can be at most 200 characters." })
  @MinLength(1, { message: "Say why it's discarded." })
  @IsString({ message: "Say why it's discarded." })
  @Transform(trim)
  reason: string;
}

@ApiSchema({
  name: "IncomingSupply",
  description: "Stock on its way: PENDING may come in the future, AGREED is confirmed to come soon.",
})
export class IncomingSupplyDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ format: "uuid", type: String, nullable: true, description: "The demand it's for (null for a seller's purchases and order pieces)." })
  demandId: string | null;
  @ApiProperty({ format: "uuid", type: String, nullable: true }) productId: string | null;
  @ApiProperty({ example: "Tomatoes" }) product: string;
  @ApiProperty({ type: String, nullable: true }) category: string | null;
  @ApiProperty({ example: "kg" }) unit: string;
  @ApiProperty() supplierName: string;
  @ApiProperty({ format: "date" }) date: string;
  @ApiProperty() quantity: number;
  @ApiProperty({ type: Number, nullable: true }) unitPrice: number | null;
  @ApiProperty({ enum: ["PENDING", "AGREED"] }) status: "PENDING" | "AGREED";
  @ApiProperty({ type: String, nullable: true }) notes: string | null;
}

@ApiSchema({ name: "StockInsight", description: "How a product's stock has behaved, from its lot history." })
export class StockInsightDto {
  @ApiProperty({ format: "uuid", type: String, nullable: true }) productId: string | null;
  @ApiProperty() product: string;
  @ApiProperty({ type: String, nullable: true }) category: string | null;
  @ApiProperty() unit: string;
  @ApiProperty({ description: "Lots received so far." }) lots: number;
  @ApiProperty() received: number;
  @ApiProperty({ description: "Left in stock, within best-before or not yet inspected." }) inStock: number;
  @ApiProperty() used: number;
  @ApiProperty() discarded: number;
  @ApiProperty({ description: "Left in lots past their best-before." }) expired: number;
  @ApiProperty({ description: "Discarded + expired, as % of received." }) wastePct: number;
  @ApiProperty({ type: Number, nullable: true, description: "Average days from stocking to best-before." })
  avgShelfLifeDays: number | null;
  @ApiProperty({ type: Number, nullable: true, description: "Average days from stocking until an emptied lot ran out." })
  avgDaysToDeplete: number | null;
  @ApiProperty({ description: "Accepted supplies that may still come (PENDING)." }) incomingPending: number;
  @ApiProperty({ description: "Supplies agreed to come soon (AGREED)." }) incomingAgreed: number;
  @ApiProperty({ format: "date", type: String, nullable: true }) lastStockedAt: string | null;
}

@ApiSchema({ name: "StockAllocationLine", description: "One line of a release plan, as it was when released." })
export class StockAllocationLineDto {
  @ApiProperty({ format: "uuid" }) releaseId: string;
  @ApiProperty({ format: "uuid", type: String, nullable: true, description: "Null once the lot was removed (after cancelling)." })
  lotId: string | null;
  @ApiProperty({ example: "LOT-261203-7KQ4MD" }) lotCode: string;
  @ApiProperty() supplierName: string;
  @ApiProperty({ format: "date" }) stockedAt: string;
  @ApiProperty({ enum: STOCK_QUALITIES, nullable: true, description: "Quality when released." }) quality: StockQualityName | null;
  @ApiProperty({ format: "date", type: String, nullable: true, description: "Best-before when released." }) bestBefore: string | null;
  @ApiProperty({ example: 30 }) take: number;
  @ApiProperty({ type: Number, nullable: true, example: 0, description: "Left in the lot right after." }) remainingAfter: number | null;
}

@ApiSchema({ name: "StockAllocation", description: "A release from stock and its release plan." })
export class StockAllocationDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ example: "REL-261203-4T9KQB" }) code: string;
  @ApiProperty({ format: "uuid", type: String, nullable: true }) productId: string | null;
  @ApiProperty({ example: "Tomatoes" }) product: string;
  @ApiProperty({ type: String, nullable: true }) category: string | null;
  @ApiProperty({ example: "kg" }) unit: string;
  @ApiProperty() requested: number;
  @ApiProperty() covered: number;
  @ApiProperty() shortfall: number;
  @ApiProperty({ type: String, nullable: true }) reason: string | null;
  @ApiProperty({ format: "date", description: "The day it was needed for." }) neededOn: string;
  @ApiProperty({ format: "date-time", type: String, nullable: true, description: "When it was cancelled; its quantities went back into the lots." })
  cancelledAt: string | null;
  @ApiProperty({ type: String, nullable: true }) cancelReason: string | null;
  @ApiProperty({ format: "date-time" }) releasedAt: string;
  @ApiProperty({ type: [StockAllocationLineDto], description: "In the order the lots were used (earliest best-before first)." })
  lines: StockAllocationLineDto[];
}

@ApiSchema({ name: "CancelStockAllocationRequest", description: "Undo a release, e.g. one made by mistake." })
export class CancelStockAllocationDto {
  @ApiPropertyOptional({ maxLength: 200, example: "Released by mistake" })
  @IsOptional()
  @MaxLength(200, { message: "Reason can be at most 200 characters." })
  @IsString({ message: "Reason must be text." })
  @Transform(trim)
  reason?: string;
}

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({
  name: "SellStockRequest",
  description: "Post stock from a lot to the market. The quantity is set aside from the lot; take back what doesn't sell.",
})
export class SellStockDto {
  @ApiProperty({ example: 30 })
  @Max(999_999_999, { message: "Quantity is too large." })
  @Min(0.001, { message: "Quantity must be more than 0." })
  @IsNumber({ maxDecimalPlaces: 3 }, { message: "Enter how much to sell (up to 3 decimals)." })
  quantity: number;

  @ApiProperty({ example: 150, description: "Your price in LKR per unit (up to 2 decimals)." })
  @Max(9_999_999_999, { message: "Unit price is too large." })
  @Min(0, { message: "Unit price can't be negative." })
  @IsNumber({ maxDecimalPlaces: 2 }, { message: "Enter your unit price (up to 2 decimals)." })
  unitPrice: number;

  @ApiProperty({ enum: MARKET_ROLES, isArray: true, description: "Who sees it on the market, any mix." })
  @IsVisibleTo()
  visibleTo: MarketRoleName[];

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @MaxLength(1000, { message: "Notes can be at most 1000 characters." })
  @IsString({ message: "Notes must be text." })
  @Transform(trim)
  notes?: string;
}

@ApiSchema({ name: "WasteStockRequest", description: "Move everything left in a lot to waste." })
export class WasteStockDto {
  @ApiPropertyOptional({ maxLength: 200, default: "Past best-before" })
  @IsOptional()
  @MaxLength(200, { message: "Reason can be at most 200 characters." })
  @IsString({ message: "Reason must be text." })
  @Transform(trim)
  reason?: string;
}

@ApiSchema({ name: "StockMarketPost", description: "A market post made from one of your stock lots." })
export class StockMarketPostDto {
  @ApiProperty({ format: "uuid" }) offerId: string;
  @ApiProperty({ format: "uuid", type: String, nullable: true }) lotId: string | null;
  @ApiProperty({ type: String, nullable: true, example: "LOT-261203-7KQ4MD" }) lotCode: string | null;
  @ApiProperty() product: string;
  @ApiProperty({ type: String, nullable: true }) category: string | null;
  @ApiProperty() unit: string;
  @ApiProperty({ description: "Set aside from the lot." }) quantity: number;
  @ApiProperty({ description: "Sold (in accepted requests)." }) taken: number;
  @ApiProperty({ description: "Not sold yet; can be taken back." }) available: number;
  @ApiProperty() unitPrice: number;
  @ApiProperty({ format: "date" }) availableFrom: string;
  @ApiProperty({ format: "date", type: String, nullable: true }) availableUntil: string | null;
  @ApiProperty({ enum: ["DRAFT", "OPEN", "CLOSED"] }) status: "DRAFT" | "OPEN" | "CLOSED";
  @ApiProperty({ enum: MARKET_ROLES, isArray: true }) visibleTo: MarketRoleName[];
  @ApiProperty({ description: "Requests awaiting your decision." }) pendingRequests: number;
  @ApiProperty({ format: "date-time" }) createdAt: string;
}

@ApiSchema({ name: "WasteRecord", description: "Stock moved to waste (discarded) from a lot." })
export class WasteRecordDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ format: "date-time" }) wastedAt: string;
  @ApiProperty() quantity: number;
  @ApiProperty({ type: String, nullable: true }) reason: string | null;
  @ApiProperty({ format: "uuid", type: String, nullable: true }) lotId: string | null;
  @ApiProperty() lotCode: string;
  @ApiProperty() product: string;
  @ApiProperty({ type: String, nullable: true }) category: string | null;
  @ApiProperty() unit: string;
  @ApiProperty() supplierName: string;
  @ApiProperty({ format: "date", type: String, nullable: true }) stockedAt: string | null;
  @ApiProperty({ enum: STOCK_QUALITIES, nullable: true }) quality: StockQualityName | null;
  @ApiProperty({ format: "date", type: String, nullable: true }) bestBefore: string | null;
}

@ApiSchema({
  name: "StockMoneySplit",
  description:
    "Where the money paid for stock went, by quantity and LKR at the lot's supply price. received = inStock + used + onMarket + sold + wasted.",
})
export class StockMoneySplitDto {
  @ApiProperty({ description: "Quantity received." }) received: number;
  @ApiProperty({ description: "Paid for what was received (received × unit price)." }) paid: number;
  @ApiProperty({ description: "Still in stock and within best-before (or not yet inspected)." }) inStock: number;
  @ApiProperty() inStockValue: number;
  @ApiProperty({ description: "Released for orders." }) used: number;
  @ApiProperty() usedCost: number;
  @ApiProperty({ description: "Posted to the market and not sold yet." }) onMarket: number;
  @ApiProperty() onMarketCost: number;
  @ApiProperty({ description: "Sold on the market." }) sold: number;
  @ApiProperty({ description: "What the sold quantity cost." }) soldCost: number;
  @ApiProperty({ description: "Earned from market sales (accepted requests × their price)." }) revenue: number;
  @ApiProperty({ description: "revenue − soldCost." }) marketProfit: number;
  @ApiProperty({ description: "Discarded, plus what's left in lots past best-before." }) wasted: number;
  @ApiProperty() wasteCost: number;
}

@ApiSchema({ name: "StockFinanceLot", description: "Money flow of one stock lot." })
export class StockFinanceLotDto extends StockMoneySplitDto {
  @ApiProperty({ format: "uuid" }) lotId: string;
  @ApiProperty() code: string;
  @ApiProperty({ format: "uuid", type: String, nullable: true }) productId: string | null;
  @ApiProperty() product: string;
  @ApiProperty({ type: String, nullable: true }) category: string | null;
  @ApiProperty() unit: string;
  @ApiProperty() supplierName: string;
  @ApiProperty({ format: "date" }) stockedAt: string;
  @ApiProperty({ enum: STOCK_LOT_STATES }) state: StockLotStateName;
  @ApiProperty({ description: "What was paid per unit (the supply's, purchase's or piece's price); 0 when unknown." }) unitPrice: number;
  @ApiProperty({ description: "False when no purchase price is recorded (e.g. own harvest): its money figures are understated." })
  costKnown: boolean;
}

@ApiSchema({ name: "StockFinanceProduct", description: "Money flow of all lots of one product." })
export class StockFinanceProductDto extends StockMoneySplitDto {
  @ApiProperty({ format: "uuid", type: String, nullable: true }) productId: string | null;
  @ApiProperty() product: string;
  @ApiProperty({ type: String, nullable: true }) category: string | null;
  @ApiProperty() unit: string;
  @ApiProperty() lots: number;
  @ApiProperty({ description: "Paid on supplies still on their way (priced ones only)." }) toPay: number;
}

@ApiSchema({ name: "StockFinanceIncoming", description: "A supply on its way and what it will cost." })
export class StockFinanceIncomingDto extends IncomingSupplyDto {
  @ApiProperty({ type: Number, nullable: true, description: "quantity × unit price; null when no price is set." })
  amount: number | null;
}

@ApiSchema({ name: "StockFinanceTotals", description: "Money totals across all lots and incoming supplies." })
export class StockFinanceTotalsDto {
  @ApiProperty() paid: number;
  @ApiProperty() inStockValue: number;
  @ApiProperty() usedCost: number;
  @ApiProperty() onMarketCost: number;
  @ApiProperty() soldCost: number;
  @ApiProperty() revenue: number;
  @ApiProperty() marketProfit: number;
  @ApiProperty() wasteCost: number;
  @ApiProperty({ description: "To pay for AGREED supplies." }) toPayAgreed: number;
  @ApiProperty({ description: "To pay for PENDING supplies." }) toPayPending: number;
  @ApiProperty({ description: "Incoming supplies with no price set yet (not in the to-pay totals)." }) unpricedIncoming: number;
  @ApiProperty({ description: "Lots with no known purchase price (valued at 0 in these totals)." }) unpricedLots: number;
}

@ApiSchema({ name: "StockFinance", description: "How money moves through your stock: paid, to pay, wasted and earned." })
export class StockFinanceDto {
  @ApiProperty({ type: StockFinanceTotalsDto }) totals: StockFinanceTotalsDto;
  @ApiProperty({ type: [StockFinanceProductDto] }) byProduct: StockFinanceProductDto[];
  @ApiProperty({ type: [StockFinanceLotDto], description: "Newest first." }) lots: StockFinanceLotDto[];
  @ApiProperty({ type: [StockFinanceIncomingDto], description: "Soonest first." }) incoming: StockFinanceIncomingDto[];
}

// ---- Seller stock ----

export const SELLER_INCOMING_KINDS = ["PURCHASE", "PIECE", "TRADE", "SUPPLY", "PRODUCE"] as const;
export type SellerIncomingKindName = (typeof SELLER_INCOMING_KINDS)[number];
export const RECEIVE_MODES = ["STOCK", "DIRECT"] as const;
export type ReceiveModeName = (typeof RECEIVE_MODES)[number];

@ApiSchema({
  name: "SellerIncoming",
  description:
    "Supply a seller asked for that was accepted but hasn't been received yet: a purchase for their stock from the market " +
    "(PURCHASE) or off-market from a trader (TRADE), a supplier's piece of one of their orders (PIECE), or a supply on " +
    "one of their stock demands (SUPPLY).",
})
export class SellerIncomingDto {
  @ApiProperty({ enum: SELLER_INCOMING_KINDS }) kind: SellerIncomingKindName;
  @ApiProperty({ format: "uuid", description: "The offer request (PURCHASE), trade request (TRADE), order piece (PIECE), supply (SUPPLY) or produce plan (PRODUCE, suppliers' own crops)." })
  id: string;
  @ApiProperty({ example: "Tomatoes" }) product: string;
  @ApiProperty({ example: "kg" }) unit: string;
  @ApiProperty({ example: 50 }) quantity: number;
  @ApiProperty({ type: Number, nullable: true, description: "LKR per unit you pay, when known." }) unitPrice: number | null;
  @ApiProperty({ example: "Green Farm" }) supplierName: string;
  @ApiProperty({ format: "date", description: "Day it's due (to collect or be delivered)." }) date: string;
  @ApiProperty({
    enum: ["ACCEPTED", "PENDING", "CONFIRMED", "AGREED"],
    description: "PURCHASE / TRADE: ACCEPTED. PIECE: the piece's status. SUPPLY: the supply's status. PRODUCE: PENDING while planned, AGREED once planted or growing.",
  })
  status: "ACCEPTED" | "PENDING" | "CONFIRMED" | "AGREED";
  @ApiProperty({ format: "uuid", type: String, nullable: true, description: "PIECE: the order it's for." }) orderId: string | null;
  @ApiProperty({ type: String, nullable: true, description: "PIECE: who the order is for." }) orderBuyer: string | null;
  @ApiProperty({ format: "uuid", type: String, nullable: true, description: "SUPPLY: the stock demand it's for." }) demandId: string | null;
  @ApiProperty({ type: String, nullable: true, description: "SUPPLY: the stock demand, e.g. \"weekly from 2026-12-07\"." }) demandLabel: string | null;
  @ApiProperty({ enum: ["PLANNED", "PLANTED", "GROWING"], nullable: true, description: "PRODUCE: where the crop is." })
  cropStatus: "PLANNED" | "PLANTED" | "GROWING" | null;
  @ApiProperty({ type: String, nullable: true }) notes: string | null;
}

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({
  name: "ReceiveStockRequest",
  description:
    "Mark incoming supply received. STOCK: it becomes a lot (batch) in your stock, awaiting its quality check; a piece's " +
    "lot is assigned straight to its order. DIRECT (pieces only): it goes straight to the buyer with the order, no lot.",
})
export class ReceiveStockDto {
  @ApiProperty({ enum: SELLER_INCOMING_KINDS })
  @IsIn(SELLER_INCOMING_KINDS, { message: "Choose what you received." })
  kind: SellerIncomingKindName;

  @ApiProperty({ format: "uuid" })
  @IsUUID("all", { message: "Choose what you received." })
  id: string;

  @ApiProperty({ enum: RECEIVE_MODES, default: "STOCK" })
  @IsIn(RECEIVE_MODES, { message: "Choose to store it in stock or deliver it directly." })
  mode: ReceiveModeName;

  @ApiPropertyOptional({ example: 120, description: "SUPPLY: the unit price, if the supply has none yet (needed to mark it supplied)." })
  @IsOptional()
  @Max(9_999_999_999, { message: "Unit price is too large." })
  @Min(0, { message: "Unit price can't be negative." })
  @IsNumber({ maxDecimalPlaces: 2 }, { message: "Enter the unit price (up to 2 decimals)." })
  unitPrice?: number;

  @ApiPropertyOptional({ example: 48, description: "STOCK: how much actually arrived (default: all of it). Can't be more than was ordered, except PRODUCE: how much you harvested." })
  @IsOptional()
  @Max(999_999_999, { message: "Quantity is too large." })
  @Min(0.001, { message: "Quantity must be more than 0." })
  @IsNumber({ maxDecimalPlaces: 3 }, { message: "Enter how much arrived (up to 3 decimals)." })
  quantity?: number;

  @ApiPropertyOptional({ description: "PRODUCE: confirm a harvest smaller than what was already sold before harvest (otherwise 409)." })
  @IsOptional()
  @IsBoolean({ message: "confirmShortfall must be true or false." })
  confirmShortfall?: boolean;
}

@ApiSchema({ name: "ReceiveStockResult" })
export class ReceiveStockResultDto {
  @ApiProperty({ format: "uuid", type: String, nullable: true, description: "The new lot (STOCK)." }) lotId: string | null;
  @ApiProperty({ type: String, nullable: true, example: "LOT-261205-7KQ4MD" }) lotCode: string | null;
  @ApiProperty({ type: Number, description: "PIECE into STOCK: how much of the lot went to the piece's order." }) assigned: number;
}

@ApiSchema({
  name: "AssignOrderStockRequest",
  description:
    "Assign stock from your lots to an order. Without lotIds, lots are chosen like a release: inspected, within " +
    "best-before on the order's day, earliest best-before first. With lotIds, only those lots are used, in that order.",
})
export class AssignOrderStockDto {
  @ApiProperty({ example: 40 })
  @Max(999_999_999, { message: "Quantity is too large." })
  @Min(0.001, { message: "Quantity must be more than 0." })
  @IsNumber({ maxDecimalPlaces: 3 }, { message: "Enter how much to assign (up to 3 decimals)." })
  quantity: number;

  @ApiPropertyOptional({ type: [String], format: "uuid" })
  @IsOptional()
  @IsUUID("all", { each: true, message: "Choose lots from your stock." })
  lotIds?: string[];
}

@ApiSchema({ name: "OrderStockPlanLine" })
export class OrderStockPlanLineDto {
  @ApiProperty({ type: StockLotDto }) lot: StockLotDto;
  @ApiProperty() take: number;
}

@ApiSchema({ name: "OrderStockPlan", description: "Which lots would cover (part of) an order. Changes nothing." })
export class OrderStockPlanDto {
  @ApiProperty() requested: number;
  @ApiProperty() covered: number;
  @ApiProperty() shortfall: number;
  @ApiProperty({ description: "Usable stock of the product on the order's day." }) available: number;
  @ApiProperty({ description: "What the order still has nothing assigned for." }) open: number;
  @ApiProperty({ type: [OrderStockPlanLineDto] }) lines: OrderStockPlanLineDto[];
  @ApiProperty({ type: [StockLotDto], description: "Every usable lot of the product, to pick from." }) usable: StockLotDto[];
  @ApiProperty({ description: "Lots of the product still awaiting their quality check (not used)." }) awaitingInspectionLots: number;
  @ApiProperty({ description: "Lots of the product past best-before on the order's day (not used)." }) expiredLots: number;
}

export const MANUAL_STOCK_BUCKETS = ["IN_STOCK", "EXTRA", "WASTE"] as const;
export type ManualStockBucketName = (typeof MANUAL_STOCK_BUCKETS)[number];

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({
  name: "CreateStockLotRequest",
  description:
    "Stock you add by hand on My stocks. IN_STOCK: a new lot (checked now if `inspection` is given, else awaiting a check). " +
    "EXTRA: a checked lot that's extra from the day it's stocked (needs `inspection`). WASTE: recorded straight to waste. " +
    "Stock on its way is a supply on one of your demands (buyers) or a buying request for your stock (sellers) instead.",
})
export class CreateStockLotDto {
  @ApiProperty({ enum: MANUAL_STOCK_BUCKETS })
  @IsIn(MANUAL_STOCK_BUCKETS, { message: "Choose where the stock goes: In stock, Extra or Waste." })
  bucket: ManualStockBucketName;

  @ApiProperty({ format: "uuid", description: "One of your products; the lot takes its name, unit and category." })
  @IsUUID("all", { message: "Choose one of your products." })
  productId: string;

  @ApiProperty({ example: 25 })
  @Min(0.001, { message: "Enter how much you're adding." })
  @IsNumber({ maxDecimalPlaces: 3 }, { message: "Enter how much you're adding (up to 3 decimals)." })
  quantity: number;

  @ApiPropertyOptional({ format: "date", description: "The day it came into stock: today or earlier. Defaults to today." })
  @IsOptional()
  @Matches(DATE, { message: "Choose the day it came into stock." })
  @IsString({ message: "Choose the day it came into stock." })
  stockedAt?: string;

  @ApiPropertyOptional({ example: "Green Farm", maxLength: 100, description: "Who it came from. Defaults to \"Added by hand\"." })
  @IsOptional()
  @MaxLength(100, { message: "Supplier can be at most 100 characters." })
  @IsString({ message: "Supplier must be text." })
  @Transform(trim)
  supplierName?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @MaxLength(500, { message: "Notes can be at most 500 characters." })
  @IsString({ message: "Notes must be text." })
  @Transform(trim)
  notes?: string;

  @ApiPropertyOptional({ type: InspectStockLotDto, description: "The quality check, done now. Required for EXTRA." })
  @IsOptional()
  @ValidateNested()
  @Type(() => InspectStockLotDto)
  inspection?: InspectStockLotDto;

  @ApiPropertyOptional({ maxLength: 200, description: "WASTE: why. Defaults to \"Past best-before\"." })
  @IsOptional()
  @MaxLength(200, { message: "Reason can be at most 200 characters." })
  @IsString({ message: "Reason must be text." })
  @Transform(trim)
  wasteReason?: string;
}
