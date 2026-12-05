import { ApiProperty, ApiPropertyOptional, ApiSchema, PartialType } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsDateString, IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateIf } from "class-validator";
import { CONSUMPTION_UNITS } from "../../consumption/dto/consumption.dto.js";
import { CONSUMPTION_PERIODS, type ConsumptionPeriodName } from "../../consumption/dto/consumption.dto.js";
import { MARKET_ROLES, type MarketRoleName } from "../../common/visible-to.js";
import { FEED_POST_STATUSES, type FeedPostStatusName } from "../../feed/dto/feed.dto.js";
import { SUPPLY_STATUSES, type SupplyStatusName } from "../../supply-demand/dto/supply.dto.js";
import { SupplyRequestPartyDto } from "../../supply-requests/dto/supply-request.dto.js";

export const SELLER_ORDER_STATUSES = ["IN_PROGRESS", "READY", "DELIVERED", "CANCELLED"] as const;
export type SellerOrderStatusName = (typeof SELLER_ORDER_STATUSES)[number];

export const ORDER_PIECE_STATUSES = ["PENDING", "CONFIRMED", "RECEIVED", "CANCELLED"] as const;
export type OrderPieceStatusName = (typeof ORDER_PIECE_STATUSES)[number];

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({
  name: "UpdateOrderRequest",
  description:
    "DELIVERED marks the buyer's supply SUPPLIED (dated the delivery day, or today if that's still ahead) and can't be " +
    "undone here. CANCELLED doesn't change the buyer's supply; tell the buyer.",
})
export class UpdateOrderDto {
  @ApiPropertyOptional({ enum: SELLER_ORDER_STATUSES, enumName: "SellerOrderStatus" })
  @IsOptional()
  @IsIn(SELLER_ORDER_STATUSES, { message: "Choose in progress, ready, delivered or cancelled." })
  status?: SellerOrderStatusName;

  @ApiPropertyOptional({ example: "Collect from the Dambulla market", maxLength: 500, nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(500, { message: "Notes can be at most 500 characters." })
  @IsString({ message: "Notes must be text." })
  @Transform(trim)
  notes?: string | null;
}

@ApiSchema({
  name: "CreateManualOrderRequest",
  description: "An off-market order: something you agreed to deliver to one of your traders outside the market.",
})
export class CreateManualOrderDto {
  @ApiProperty({ format: "uuid", description: "One of your traders (GET /traders): who it's for." })
  @IsUUID("all", { message: "Choose who the order is for." })
  traderId: string;

  @ApiProperty({ example: "Tomatoes", maxLength: 100 })
  @MaxLength(100, { message: "Product can be at most 100 characters." })
  @IsNotEmpty({ message: "Enter the product." })
  @IsString({ message: "Enter the product." })
  @Transform(trim)
  product: string;

  @ApiProperty({ enum: CONSUMPTION_UNITS, example: "kg" })
  @IsIn(CONSUMPTION_UNITS, { message: `Unit must be one of: ${CONSUMPTION_UNITS.join(", ")}.` })
  unit: string;

  @ApiProperty({ example: 100, description: "What you agreed to deliver (up to 3 decimals)." })
  @Max(999_999_999, { message: "Quantity is too large." })
  @Min(0.001, { message: "Quantity must be more than 0." })
  @IsNumber({ maxDecimalPlaces: 3 }, { message: "Enter the quantity (up to 3 decimals)." })
  quantity: number;

  @ApiProperty({ example: 200, description: "LKR per unit they pay (up to 2 decimals)." })
  @Max(9_999_999_999, { message: "Unit price is too large." })
  @Min(0, { message: "Unit price can't be negative." })
  @IsNumber({ maxDecimalPlaces: 2 }, { message: "Enter the unit price (up to 2 decimals)." })
  unitPrice: number;

  @ApiProperty({ example: "2026-12-10", description: "Agreed delivery day (YYYY-MM-DD)." })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Choose a valid delivery day." })
  date: string;

  @ApiPropertyOptional({ maxLength: 500, nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(500, { message: "Notes can be at most 500 characters." })
  @IsString({ message: "Notes must be text." })
  @Transform(trim)
  notes?: string | null;
}

@ApiSchema({ name: "SellerOrderTrader", description: "The trader an off-market order is for." })
export class OrderTraderDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ example: "City Grocers" })
  name: string;

  @ApiProperty({ nullable: true, type: String })
  phone: string | null;
}

@ApiSchema({ name: "CreateOrderPieceRequest", description: "Part of an order sourced from a smaller supplier." })
export class CreateOrderPieceDto {
  @ApiProperty({ example: "Sunil (Nuwara Eliya)", maxLength: 100 })
  @MaxLength(100, { message: "Supplier name can be at most 100 characters." })
  @IsNotEmpty({ message: "Enter the supplier's name." })
  @IsString({ message: "Enter the supplier's name." })
  @Transform(trim)
  supplierName: string;

  @ApiPropertyOptional({ example: "0771234567", maxLength: 30, nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(30, { message: "Phone can be at most 30 characters." })
  @IsString({ message: "Phone must be text." })
  @Transform(trim)
  supplierPhone?: string | null;

  @ApiProperty({ example: 20, description: "Quantity in the order's unit (up to 3 decimals)." })
  @Max(999_999_999, { message: "Quantity is too large." })
  @Min(0.001, { message: "Quantity must be more than 0." })
  @IsNumber({ maxDecimalPlaces: 3 }, { message: "Enter the quantity (up to 3 decimals)." })
  quantity: number;

  @ApiPropertyOptional({ example: 120, description: "What you pay, in LKR per unit.", nullable: true, type: Number })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Max(9_999_999_999, { message: "Unit price is too large." })
  @Min(0, { message: "Unit price can't be negative." })
  @IsNumber({ maxDecimalPlaces: 2 }, { message: "Enter the unit price (up to 2 decimals)." })
  unitPrice?: number | null;

  @ApiProperty({ example: "2026-12-02", description: "Day you collect it (YYYY-MM-DD)." })
  @IsDateString({ strict: true }, { message: "Choose a valid date." })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Choose a valid date." })
  date: string;

  @ApiPropertyOptional({ maxLength: 500, nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(500, { message: "Notes can be at most 500 characters." })
  @IsString({ message: "Notes must be text." })
  @Transform(trim)
  notes?: string | null;
}

@ApiSchema({ name: "UpdateOrderPieceRequest", description: "Fields to change; omitted fields stay as they are." })
export class UpdateOrderPieceDto extends PartialType(CreateOrderPieceDto) {
  @ApiPropertyOptional({ enum: ORDER_PIECE_STATUSES, enumName: "OrderPieceStatus" })
  @IsOptional()
  @IsIn(ORDER_PIECE_STATUSES, { message: "Choose pending, confirmed, received or cancelled." })
  status?: OrderPieceStatusName;
}

@ApiSchema({ name: "OrderPiece" })
export class OrderPieceDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ example: "Sunil (Nuwara Eliya)" })
  supplierName: string;

  @ApiProperty({ nullable: true, type: String })
  supplierPhone: string | null;

  @ApiProperty({ example: 20 })
  quantity: number;

  @ApiProperty({ nullable: true, type: Number, description: "LKR per unit you pay." })
  unitPrice: number | null;

  @ApiProperty({ format: "date" })
  date: string;

  @ApiProperty({ nullable: true, type: String })
  notes: string | null;

  @ApiProperty({ enum: ORDER_PIECE_STATUSES, enumName: "OrderPieceStatus" })
  status: OrderPieceStatusName;

  @ApiProperty({
    format: "uuid",
    nullable: true,
    type: String,
    description: "The AgriSync supplier, when the piece came from their request on the suppliers' feed.",
  })
  supplierUserId: string | null;

  @ApiProperty({
    format: "uuid",
    nullable: true,
    type: String,
    description: "Set when you received this piece into your stock; it then counts toward the order through its lot.",
  })
  lotId: string | null;

  @ApiProperty({ nullable: true, type: String, example: "LOT-261205-7KQ4MD" })
  lotCode: string | null;

  @ApiProperty({ format: "date-time" })
  createdAt: string;
}

@ApiSchema({ name: "SellerOrderStockLine", description: "Stock taken from one of your lots for an order." })
export class OrderStockLineDto {
  @ApiProperty({ format: "uuid", nullable: true, type: String })
  lotId: string | null;

  @ApiProperty({ example: "LOT-261205-7KQ4MD" })
  lotCode: string;

  @ApiProperty()
  supplierName: string;

  @ApiProperty({ enum: ["EXCELLENT", "GOOD", "FAIR", "POOR"], nullable: true })
  quality: "EXCELLENT" | "GOOD" | "FAIR" | "POOR" | null;

  @ApiProperty({ format: "date", nullable: true, type: String })
  bestBefore: string | null;

  @ApiProperty()
  quantity: number;
}

@ApiSchema({ name: "SellerOrderStock", description: "Stock from your lots assigned to the order (not taken back)." })
export class OrderStockDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ example: "REL-261205-Q4MD7K" })
  code: string;

  @ApiProperty()
  quantity: number;

  @ApiProperty({ type: [OrderStockLineDto] })
  lines: OrderStockLineDto[];

  @ApiProperty({ format: "date-time" })
  assignedAt: string;
}

@ApiSchema({ name: "SellerOrderPost" })
export class OrderPostDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ enum: FEED_POST_STATUSES, enumName: "FeedPostStatus" })
  status: FeedPostStatusName;

  @ApiProperty({ enum: MARKET_ROLES, enumName: "MarketRole", isArray: true, description: "Who sees it." })
  visibleTo: MarketRoleName[];
}

@ApiSchema({
  name: "SellerOrder",
  description:
    "An accepted supply request the seller (or a supplier dealing directly with the buyer) fills. Sellers can split it " +
    "into pieces from smaller suppliers and publish the unassigned part to the suppliers' feed.",
})
export class OrderDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "Market orders: the accepted supply request." })
  requestId: string | null;

  @ApiProperty({ enum: ["MARKET", "MANUAL"], description: "MARKET: from an accepted request on the market. MANUAL: entered by you, off-market." })
  source: "MARKET" | "MANUAL";

  @ApiProperty({ type: OrderTraderDto, nullable: true, description: "Off-market orders: the trader it's for." })
  trader: OrderTraderDto | null;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "Off-market orders made from an accepted selling request." })
  fromTradeRequestId: string | null;

  @ApiProperty({ example: "Nimal Perera", description: "Who it's for: the market buyer or the trader." })
  buyerName: string;

  @ApiProperty({ enum: SELLER_ORDER_STATUSES, enumName: "SellerOrderStatus" })
  status: SellerOrderStatusName;

  @ApiProperty({ nullable: true, type: String })
  notes: string | null;

  @ApiProperty({ type: SupplyRequestPartyDto })
  buyer: SupplyRequestPartyDto;

  @ApiProperty({ example: "Carrots" })
  product: string;

  @ApiProperty({ example: "kg" })
  unit: string;

  @ApiProperty({ enum: CONSUMPTION_PERIODS, enumName: "ConsumptionPeriod" })
  period: ConsumptionPeriodName;

  @ApiProperty({ format: "date" })
  periodStart: string;

  @ApiProperty({ format: "date" })
  periodEnd: string;

  @ApiProperty({ format: "date", nullable: true, type: String })
  portionDueDate: string | null;

  @ApiProperty({ example: 100, description: "What you agreed to deliver." })
  quantity: number;

  @ApiProperty({ example: 150, description: "LKR per unit the buyer pays." })
  unitPrice: number;

  @ApiProperty({ format: "date", description: "Agreed delivery day." })
  date: string;

  @ApiProperty({
    enum: SUPPLY_STATUSES,
    enumName: "SupplyStatus",
    nullable: true,
    description: "The buyer's supply for this order; null when the buyer deleted it.",
  })
  buyerSupplyStatus: SupplyStatusName | null;

  @ApiProperty({
    enum: ORDER_PIECE_STATUSES,
    nullable: true,
    type: String,
    description: "Supplier orders: the piece of the seller's order this fills, as it stands on the seller's side. Null for other orders.",
  })
  buyerPieceStatus: OrderPieceStatusName | null;

  @ApiProperty({
    enum: ["FAILED", "SHORTFALL"],
    nullable: true,
    type: String,
    description: "Orders for a crop sold before harvest: the crop failed, or was harvested short of what was sold. Source elsewhere or cancel.",
  })
  planRisk: "FAILED" | "SHORTFALL" | null;

  @ApiProperty({ type: [OrderPieceDto] })
  pieces: OrderPieceDto[];

  @ApiProperty({ type: [OrderStockDto], description: "Stock from your lots assigned to this order." })
  stock: OrderStockDto[];

  @ApiProperty({ description: "Quantity from your own stock (assigned lots)." })
  fromStock: number;

  @ApiProperty({ description: "Quantity in pieces that aren't cancelled (and weren't received into stock) plus stock from your lots." })
  assigned: number;

  @ApiProperty({ description: "Quantity in RECEIVED pieces plus stock from your lots (already in hand)." })
  received: number;

  @ApiProperty({ description: "quantity − assigned, never below 0." })
  unassigned: number;

  @ApiProperty({ description: "quantity × unitPrice, LKR." })
  revenue: number;

  @ApiProperty({
    description: "Sum of quantity × unit price over pieces that aren't cancelled and have a price, plus stock from your lots at what you paid for it, LKR.",
  })
  cost: number;

  @ApiProperty({ description: "revenue − cost, LKR." })
  margin: number;

  @ApiProperty({ description: "Some pieces that aren't cancelled have no unit price, so cost is incomplete." })
  costIncomplete: boolean;

  @ApiProperty({ type: OrderPostDto, nullable: true, description: "The order's post on the market, if it has one." })
  post: OrderPostDto | null;

  @ApiProperty({ description: "Suppliers' requests on this order still waiting for your decision." })
  pendingRequests: number;

  @ApiProperty({ format: "date-time", nullable: true, type: String })
  deliveredAt: string | null;

  @ApiProperty({ format: "date-time" })
  createdAt: string;
}
