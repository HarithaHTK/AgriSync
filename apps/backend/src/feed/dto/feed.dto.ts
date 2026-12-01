import { ApiProperty, ApiPropertyOptional, ApiSchema } from "@nestjs/swagger";
import { IsIn, IsOptional, IsUUID } from "class-validator";
import { CONSUMPTION_PERIODS, type ConsumptionPeriodName } from "../../consumption/dto/consumption.dto.js";
import { DEMAND_FULFILLMENTS, type DemandFulfillmentName } from "../../supply-demand/dto/demand.dto.js";

export const FEED_POST_STATUSES = ["OPEN", "CLOSED"] as const;
export type FeedPostStatusName = (typeof FEED_POST_STATUSES)[number];

/** SELLERS: sellers only. SUPPLIERS: suppliers only (sellers' order posts). ALL: sellers and suppliers. */
export const FEED_AUDIENCES = ["SELLERS", "SUPPLIERS", "ALL"] as const;
export type FeedAudienceName = (typeof FEED_AUDIENCES)[number];
/** What a buyer can choose when publishing a demand. */
export const BUYER_AUDIENCES = ["SELLERS", "ALL"] as const satisfies readonly FeedAudienceName[];
export type BuyerAudienceName = (typeof BUYER_AUDIENCES)[number];

export const FEED_POST_SOURCES = ["BUYER", "SELLER", "SUPPLIER"] as const;
export type FeedPostSourceName = (typeof FEED_POST_SOURCES)[number];

export const FEED_POST_EVENT_TYPES = ["PUBLISHED", "INCREASED", "REDUCED", "ARRANGED", "CLOSED", "REOPENED", "WITHDRAWN"] as const;
export type FeedPostEventTypeName = (typeof FEED_POST_EVENT_TYPES)[number];

@ApiSchema({ name: "PublishFeedPostRequest" })
export class PublishFeedPostDto {
  @ApiProperty({ format: "uuid", description: "One of your demands that isn't fulfilled yet." })
  @IsUUID("all", { message: "Choose one of your demands." })
  demandId: string;

  @ApiPropertyOptional({
    enum: BUYER_AUDIENCES,
    enumName: "BuyerFeedAudience",
    default: "SELLERS",
    description: "SELLERS (default): sellers take it and source from smaller suppliers. ALL: suppliers see it too and can offer directly.",
  })
  @IsOptional()
  @IsIn(BUYER_AUDIENCES, { message: "Choose who can see the post: sellers only, or sellers and suppliers." })
  audience?: BuyerAudienceName;
}

@ApiSchema({ name: "PublishOrderPostRequest" })
export class PublishOrderPostDto {
  @ApiProperty({ format: "uuid", description: "One of your open orders with quantity not yet assigned to a supplier." })
  @IsUUID("all", { message: "Choose one of your orders." })
  orderId: string;
}

@ApiSchema({ name: "UpdateFeedPostRequest" })
export class UpdateFeedPostDto {
  @ApiProperty({ enum: BUYER_AUDIENCES, enumName: "BuyerFeedAudience" })
  @IsIn(BUYER_AUDIENCES, { message: "Choose who can see the post: sellers only, or sellers and suppliers." })
  audience: BuyerAudienceName;
}

@ApiSchema({ name: "ListFeedQuery" })
export class ListFeedQueryDto {
  @ApiPropertyOptional({ enum: FEED_POST_STATUSES, enumName: "FeedPostStatus" })
  @IsOptional()
  @IsIn(FEED_POST_STATUSES, { message: "status must be OPEN or CLOSED." })
  status?: FeedPostStatusName;
}

@ApiSchema({ name: "FeedPostPortion" })
export class FeedPostPortionDto {
  @ApiProperty({ format: "uuid", description: "The demand portion; sellers pass it when requesting to supply this portion." })
  id: string;

  @ApiProperty({ format: "date", example: "2026-12-02" })
  dueDate: string;

  @ApiProperty({ example: 25 })
  quantity: number;

  @ApiProperty({ example: 15, description: "Still needed for this portion: quantity − agreed and supplied, never below 0." })
  remaining: number;
}

@ApiSchema({ name: "FeedPostEvent", description: "One change to a post. `previous*` are set when that value changed." })
export class FeedPostEventDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ enum: FEED_POST_EVENT_TYPES, enumName: "FeedPostEventType" })
  type: FeedPostEventTypeName;

  @ApiProperty({ example: 150 })
  quantity: number;

  @ApiProperty({ example: 120 })
  remaining: number;

  @ApiProperty({ nullable: true, type: Number, example: 100 })
  previousQuantity: number | null;

  @ApiProperty({ nullable: true, type: Number, example: 70 })
  previousRemaining: number | null;

  @ApiProperty({ format: "date-time" })
  createdAt: string;
}

@ApiSchema({ name: "FeedPostAuthor" })
export class FeedPostAuthorDto {
  @ApiProperty({ example: "Nimal" })
  firstName: string;

  @ApiProperty({ example: "Perera" })
  lastName: string;
}

@ApiSchema({
  name: "FeedPost",
  description:
    "A demand published to the AgriSync feed: a buyer's demand (source BUYER) or the part of a seller's (SELLER) or " +
    "supplier's (SUPPLIER) order that has no supplier yet. It follows its source: quantity and still-needed update as it changes, and it closes " +
    "(but stays listed) once suppliers have agreed to the whole quantity, or it is withdrawn.",
})
export class FeedPostDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ enum: FEED_POST_SOURCES, enumName: "FeedPostSource", description: "BUYER: a buyer's demand. SELLER / SUPPLIER: a seller's or supplier's order." })
  source: FeedPostSourceName;

  @ApiProperty({ enum: FEED_AUDIENCES, enumName: "FeedAudience" })
  audience: FeedAudienceName;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "Buyer posts; null once the buyer deleted the demand." })
  demandId: string | null;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "Seller posts: the seller's order." })
  orderId: string | null;

  @ApiProperty({ type: FeedPostAuthorDto, description: "The buyer or seller who published it (name only)." })
  postedBy: FeedPostAuthorDto;

  @ApiProperty({ format: "date", nullable: true, type: String, description: "Seller posts: the day the seller needs it by." })
  dueDate: string | null;

  @ApiProperty({ example: "Urea fertilizer" })
  product: string;

  @ApiProperty({ nullable: true, type: String, example: "Fertilizer" })
  category: string | null;

  @ApiProperty({ enum: CONSUMPTION_PERIODS, enumName: "ConsumptionPeriod" })
  period: ConsumptionPeriodName;

  @ApiProperty({ format: "date", example: "2026-11-30" })
  periodStart: string;

  @ApiProperty({ format: "date", example: "2026-12-06" })
  periodEnd: string;

  @ApiProperty({ example: "kg" })
  unit: string;

  @ApiProperty({ enum: DEMAND_FULFILLMENTS, enumName: "DemandFulfillment" })
  fulfillment: DemandFulfillmentName;

  @ApiProperty({ nullable: true, type: String })
  notes: string | null;

  @ApiProperty({ example: 100 })
  quantity: number;

  @ApiProperty({ example: 30, description: "Quantity delivered (SUPPLIED)." })
  supplied: number;

  @ApiProperty({ example: 50, description: "Quantity suppliers have agreed to or delivered (AGREED + SUPPLIED). PENDING supplies don't count." })
  arranged: number;

  @ApiProperty({ example: 50, description: "Still needed: quantity − arranged, never below 0. The post closes when this reaches 0." })
  remaining: number;

  @ApiProperty({ type: [FeedPostPortionDto], description: "Empty unless the demand is filled in portions." })
  portions: FeedPostPortionDto[];

  @ApiProperty({ enum: FEED_POST_STATUSES, enumName: "FeedPostStatus" })
  status: FeedPostStatusName;

  @ApiProperty({ format: "date-time", nullable: true, type: String })
  closedAt: string | null;

  @ApiProperty({ format: "date-time" })
  publishedAt: string;

  @ApiProperty({ format: "date-time" })
  updatedAt: string;

  @ApiProperty({ type: [FeedPostEventDto], description: "Every change, newest first." })
  events: FeedPostEventDto[];
}
