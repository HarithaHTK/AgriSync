import { ApiProperty, ApiPropertyOptional, ApiSchema, OmitType, PartialType } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsBoolean, IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateIf } from "class-validator";
import { CONSUMPTION_UNITS } from "../../consumption/dto/consumption.dto.js";

export const TRADE_DIRECTIONS = ["SELL", "BUY"] as const;
export type TradeDirectionName = (typeof TRADE_DIRECTIONS)[number];
export const TRADE_REQUEST_STATUSES = ["PENDING", "ACCEPTED", "REJECTED", "WITHDRAWN", "CANCELLED"] as const;
export type TradeRequestStatusName = (typeof TRADE_REQUEST_STATUSES)[number];

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);
const trimOrNull = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() || null : value);

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({
  name: "CreateTradeRequestRequest",
  description:
    "An off-market request with one of your traders. SELL: you offer to supply them (needs unitPrice); when they agree, " +
    "mark it accepted and it becomes an order. BUY: you ask them for stock, for one of your orders (targetOrderId) or " +
    "for your stock (forStock); when they agree, it becomes a piece of that order, or waits under Incoming.",
})
export class CreateTradeRequestDto {
  @ApiProperty({ enum: TRADE_DIRECTIONS })
  @IsIn(TRADE_DIRECTIONS, { message: "Choose selling or buying." })
  direction: TradeDirectionName;

  @ApiProperty({ format: "uuid", description: "One of your traders (GET /traders)." })
  @IsUUID("all", { message: "Choose a trader." })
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

  @ApiProperty({ example: 50 })
  @Max(999_999_999, { message: "Quantity is too large." })
  @Min(0.001, { message: "Quantity must be more than 0." })
  @IsNumber({ maxDecimalPlaces: 3 }, { message: "Enter the quantity (up to 3 decimals)." })
  quantity: number;

  @ApiPropertyOptional({ example: 180, nullable: true, type: Number, description: "LKR per unit. Required for SELL; for BUY, when known." })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Max(9_999_999_999, { message: "Unit price is too large." })
  @Min(0, { message: "Unit price can't be negative." })
  @IsNumber({ maxDecimalPlaces: 2 }, { message: "Enter the unit price (up to 2 decimals)." })
  unitPrice?: number | null;

  @ApiProperty({ example: "2026-12-10", description: "Day to deliver (SELL) or to receive it (BUY), YYYY-MM-DD." })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Choose a valid date." })
  date: string;

  @ApiPropertyOptional({ maxLength: 500, nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(500, { message: "Notes can be at most 500 characters." })
  @IsString({ message: "Notes must be text." })
  @Transform(trimOrNull)
  notes?: string | null;

  @ApiPropertyOptional({ default: false, description: "BUY: for your own stock." })
  @IsOptional()
  @IsBoolean({ message: "forStock must be true or false." })
  forStock?: boolean;

  @ApiPropertyOptional({ format: "uuid", description: "BUY: one of your open orders, in the same unit." })
  @IsOptional()
  @IsUUID("all", { message: "Choose one of your orders." })
  targetOrderId?: string;

  @ApiPropertyOptional({ format: "uuid", description: "BUY: one of your stock demands (Supply & demand), in the same unit." })
  @IsOptional()
  @IsUUID("all", { message: "Choose one of your demands." })
  demandId?: string;

  @ApiPropertyOptional({ format: "uuid", description: "BUY for a demand split into portions: which portion." })
  @IsOptional()
  @IsUUID("all", { message: "Choose one of the demand's portions." })
  portionId?: string;
}

@ApiSchema({
  name: "LinkRequestRequest",
  description:
    "Link an accepted stock purchase that hasn't been received yet to one of your orders (it becomes a supplier piece of " +
    "it) or stock demands (it becomes a supply on it). Exactly one of orderId / demandId.",
})
export class LinkRequestDto {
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

@ApiSchema({ name: "UpdateTradeRequestRequest", description: "Pending requests only. Direction can't change." })
export class UpdateTradeRequestDto extends PartialType(OmitType(CreateTradeRequestDto, ["direction"] as const)) {}

@ApiSchema({ name: "RejectTradeRequestRequest" })
export class RejectTradeRequestDto {
  @ApiPropertyOptional({ maxLength: 300, example: "They found another supplier" })
  @IsOptional()
  @MaxLength(300, { message: "Reason can be at most 300 characters." })
  @IsString({ message: "Reason must be text." })
  @Transform(trimOrNull)
  reason?: string | null;
}

@ApiSchema({ name: "ListTradeRequestsQuery" })
export class ListTradeRequestsQueryDto {
  @ApiPropertyOptional({ enum: TRADE_DIRECTIONS })
  @IsOptional()
  @IsIn(TRADE_DIRECTIONS, { message: "Direction must be SELL or BUY." })
  direction?: TradeDirectionName;
}

@ApiSchema({ name: "TradeRequestTrader" })
export class TradeRequestTraderDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty() name: string;
  @ApiProperty({ type: String, nullable: true }) phone: string | null;
}

@ApiSchema({
  name: "TradeRequest",
  description: "An off-market request you track with one of your traders, or a Manual one added as a supply (fromSupply).",
})
export class TradeRequestDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ enum: TRADE_DIRECTIONS }) direction: TradeDirectionName;
  @ApiProperty({ type: TradeRequestTraderDto }) trader: TradeRequestTraderDto;
  @ApiProperty() product: string;
  @ApiProperty() unit: string;
  @ApiProperty() quantity: number;
  @ApiProperty({ type: Number, nullable: true }) unitPrice: number | null;
  @ApiProperty({ format: "date" }) date: string;
  @ApiProperty({ type: String, nullable: true }) notes: string | null;
  @ApiProperty({ enum: TRADE_REQUEST_STATUSES }) status: TradeRequestStatusName;
  @ApiProperty({ type: String, nullable: true }) rejectReason: string | null;
  @ApiProperty({ format: "date-time", type: String, nullable: true }) decidedAt: string | null;
  @ApiProperty({ description: "BUY: for your own stock." }) forStock: boolean;
  @ApiProperty({ format: "uuid", type: String, nullable: true, description: "BUY: the order it's for." }) targetOrderId: string | null;
  @ApiProperty({ type: String, nullable: true, description: "BUY: who the target order is for." }) targetOrderBuyer: string | null;
  @ApiProperty({ format: "uuid", type: String, nullable: true, description: "BUY: the stock demand it's for." }) demandId: string | null;
  @ApiProperty({ format: "uuid", type: String, nullable: true }) portionId: string | null;
  @ApiProperty({ type: String, nullable: true, description: "BUY: the stock demand, e.g. \"Tomatoes · week of 2026-12-07\"." }) demandLabel: string | null;
  @ApiProperty({ format: "uuid", type: String, nullable: true, description: "BUY for a demand, accepted: the supply it became." })
  supplyId: string | null;
  @ApiProperty({
    description: "BUY for a demand: added by hand as a supply on Supply & demand (shown as Manual). Its status follows the supply.",
  })
  fromSupply: boolean;
  @ApiProperty({ description: "The trader is an AgriSync user: they accept or reject it themselves (GET /api/trade-requests/received)." })
  traderOnAgriSync: boolean;
  @ApiProperty({ enum: ["PENDING", "AGREED", "SUPPLIED", "CANCELLED"], nullable: true, description: "The status of supplyId, when there is one." })
  supplyStatus: "PENDING" | "AGREED" | "SUPPLIED" | "CANCELLED" | null;
  @ApiProperty({ format: "uuid", type: String, nullable: true, description: "SELL, accepted: the order it became." }) orderId: string | null;
  @ApiProperty({ format: "uuid", type: String, nullable: true, description: "BUY for an order, accepted: the piece it became." })
  pieceId: string | null;
  @ApiProperty({ format: "date-time", type: String, nullable: true, description: "BUY for stock: when it was received." })
  receivedAt: string | null;
  @ApiProperty({ type: String, nullable: true, description: "BUY for stock, received: the lot's code." }) lotCode: string | null;
  @ApiProperty({ format: "date-time" }) createdAt: string;
}

@ApiSchema({ name: "TradeRequestSender", description: "Who sent you a manual request." })
export class TradeRequestSenderDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty() firstName: string;
  @ApiProperty() lastName: string;
  @ApiProperty({ enum: ["BUYER", "SELLER", "SUPPLIER", "ADMIN"] }) role: "BUYER" | "SELLER" | "SUPPLIER" | "ADMIN";
}

@ApiSchema({
  name: "ReceivedTradeRequest",
  description: "A manual request another AgriSync user sent you (you're their trader). Accept or reject it to continue.",
})
export class ReceivedTradeRequestDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ type: TradeRequestSenderDto }) from: TradeRequestSenderDto;
  @ApiProperty({ enum: ["BUYING", "SELLING"], description: "For you: BUYING when they offer to sell to you, SELLING when they ask to buy from you." })
  side: "BUYING" | "SELLING";
  @ApiProperty() product: string;
  @ApiProperty() unit: string;
  @ApiProperty() quantity: number;
  @ApiProperty({ type: Number, nullable: true }) unitPrice: number | null;
  @ApiProperty({ format: "date", description: "Day it's to be delivered." }) date: string;
  @ApiProperty({ type: String, nullable: true }) notes: string | null;
  @ApiProperty({ enum: TRADE_REQUEST_STATUSES }) status: TradeRequestStatusName;
  @ApiProperty({ type: String, nullable: true }) rejectReason: string | null;
  @ApiProperty({ format: "date-time", type: String, nullable: true }) decidedAt: string | null;
  @ApiProperty({ format: "date-time" }) createdAt: string;
}
