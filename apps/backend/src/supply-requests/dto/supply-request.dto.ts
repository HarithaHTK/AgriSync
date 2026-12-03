import { ApiProperty, ApiPropertyOptional, ApiSchema } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsBoolean, IsDateString, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from "class-validator";
import { CONSUMPTION_PERIODS, type ConsumptionPeriodName } from "../../consumption/dto/consumption.dto.js";
import { FEED_POST_STATUSES, type FeedPostStatusName } from "../../feed/dto/feed.dto.js";

export const SUPPLY_REQUEST_STATUSES = ["PENDING", "ACCEPTED", "REJECTED", "WITHDRAWN", "CANCELLED"] as const;
export type SupplyRequestStatusName = (typeof SUPPLY_REQUEST_STATUSES)[number];

const REQUESTER_ROLES = ["BUYER", "SELLER", "SUPPLIER"] as const;
const RECIPIENT_ROLES = ["BUYER", "SELLER", "SUPPLIER"] as const;
const PIECE_STATUSES = ["PENDING", "CONFIRMED", "RECEIVED", "CANCELLED"] as const;

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({ name: "SendSupplyRequestRequest", description: "A seller's or supplier's offer to supply part of what a feed post needs." })
export class SendSupplyRequestDto {
  @ApiProperty({ format: "uuid", description: "An open post from the feed (see /api/feed)." })
  @IsUUID("all", { message: "Choose a post from the feed." })
  postId: string;

  @ApiPropertyOptional({
    format: "uuid",
    description: "Required when the demand is filled in portions: one of the post's portions (portions[].id).",
  })
  @IsOptional()
  @IsUUID("all", { message: "Choose one of the post's portions." })
  portionId?: string;

  @ApiProperty({ example: 30, description: "Quantity in the post's unit, up to what it (or the portion) still needs." })
  @Max(999_999_999, { message: "Quantity is too large." })
  @Min(0.001, { message: "Quantity must be more than 0." })
  @IsNumber({ maxDecimalPlaces: 3 }, { message: "Enter the quantity (up to 3 decimals)." })
  quantity: number;

  @ApiProperty({ example: 150, description: "Your price in LKR per unit (up to 2 decimals)." })
  @Max(9_999_999_999, { message: "Unit price is too large." })
  @Min(0, { message: "Unit price can't be negative." })
  @IsNumber({ maxDecimalPlaces: 2 }, { message: "Enter your unit price (up to 2 decimals)." })
  unitPrice: number;

  @ApiProperty({
    example: "2026-12-02",
    description: "Day you'd deliver (YYYY-MM-DD). Defaults to the portion's day in the portal; any day is allowed and the buyer decides.",
  })
  @IsDateString({ strict: true }, { message: "Choose a valid delivery date." })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Choose a valid delivery date." })
  date: string;

  @ApiPropertyOptional({ example: "Grade A, delivered to your store", maxLength: 500 })
  @IsOptional()
  @MaxLength(500, { message: "Notes can be at most 500 characters." })
  @IsString({ message: "Notes must be text." })
  @Transform(trim)
  notes?: string;
}

@ApiSchema({ name: "AcceptSupplyRequestRequest" })
export class AcceptSupplyRequestDto {
  @ApiPropertyOptional({
    default: false,
    description: "Accept even if it takes the demand (or portion) over what's still not arranged with suppliers.",
  })
  @IsOptional()
  @IsBoolean({ message: "force must be true or false." })
  force?: boolean;
}

@ApiSchema({ name: "RejectSupplyRequestRequest" })
export class RejectSupplyRequestDto {
  @ApiPropertyOptional({ example: "Price is too high", maxLength: 300, description: "Shown to the seller." })
  @IsOptional()
  @MaxLength(300, { message: "The reason can be at most 300 characters." })
  @IsString({ message: "The reason must be text." })
  @Transform(trim)
  reason?: string;
}

@ApiSchema({ name: "SupplyRequestParty" })
export class SupplyRequestPartyDto {
  @ApiProperty({ example: "Nimal" })
  firstName: string;

  @ApiProperty({ example: "Perera" })
  lastName: string;

  @ApiProperty({ example: "nimal@example.com" })
  email: string;
}

@ApiSchema({
  name: "SupplyRequest",
  description:
    "A request, made from a feed post, to supply part of what it needs. `seller` is the requester (a seller or a " +
    "supplier) and `buyer` is who decides: the buyer of a demand, or the seller of an order (targetOrderId). A buyer " +
    "accepting adds a PENDING supply to their records and an order for the requester; a seller accepting adds a piece to their order.",
})
export class SupplyRequestDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ description: "Uploaded history: read-only, and only the uploader sees it." })
  imported: boolean;

  @ApiProperty({ enum: SUPPLY_REQUEST_STATUSES, enumName: "SupplyRequestStatus" })
  status: SupplyRequestStatusName;

  @ApiProperty({ format: "uuid", description: "The requester's user id (buyers can look them up at /api/suppliers/sellers/{id})." })
  sellerId: string;

  @ApiProperty({ type: SupplyRequestPartyDto, description: "The requester." })
  seller: SupplyRequestPartyDto;

  @ApiProperty({ enum: REQUESTER_ROLES, enumName: "SupplyRequesterRole" })
  requesterRole: (typeof REQUESTER_ROLES)[number];

  @ApiProperty({ type: SupplyRequestPartyDto, description: "Who decides: the buyer, or the seller of the order." })
  buyer: SupplyRequestPartyDto;

  @ApiProperty({ enum: RECIPIENT_ROLES, enumName: "SupplyRecipientRole" })
  recipientRole: (typeof RECIPIENT_ROLES)[number];

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "Set when the request is on a seller's order post." })
  targetOrderId: string | null;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "The order piece created when the seller accepted it." })
  pieceId: string | null;

  @ApiProperty({ enum: PIECE_STATUSES, enumName: "OrderPieceStatus", nullable: true, description: "Where that piece stands." })
  pieceStatus: (typeof PIECE_STATUSES)[number] | null;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "Null once the post was removed." })
  postId: string | null;

  @ApiProperty({ enum: FEED_POST_STATUSES, enumName: "FeedPostStatus", nullable: true })
  postStatus: FeedPostStatusName | null;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "Null once the demand was deleted." })
  demandId: string | null;

  @ApiProperty({ format: "uuid", nullable: true, type: String })
  portionId: string | null;

  @ApiProperty({ format: "date", nullable: true, type: String, description: "Day the portion is needed by, for portioned demands." })
  portionDueDate: string | null;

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

  @ApiProperty({ example: 30 })
  quantity: number;

  @ApiProperty({ example: 150, description: "LKR per unit." })
  unitPrice: number;

  @ApiProperty({ format: "date", description: "Proposed delivery day." })
  date: string;

  @ApiProperty({ nullable: true, type: String })
  notes: string | null;

  @ApiProperty({ nullable: true, type: String })
  rejectReason: string | null;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "The supply created on accept." })
  supplyId: string | null;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "The requester's order, created when a buyer accepts." })
  orderId: string | null;

  @ApiProperty({
    format: "uuid",
    nullable: true,
    type: String,
    description: "Set when this deal came from a request on a produce offer (see /api/offers); the offer's poster is `seller`.",
  })
  offerId: string | null;

  @ApiProperty({
    description:
      "Recipient view, pending requests only: accepting would take the demand (or portion) over what's still not arranged " +
      "with suppliers (counting pending supplies), or the order over what's not assigned. Always false for requesters.",
  })
  overCommits: boolean;

  @ApiProperty({ format: "date-time", nullable: true, type: String })
  decidedAt: string | null;

  @ApiProperty({ format: "date-time" })
  createdAt: string;
}
