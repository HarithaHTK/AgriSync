import { ApiProperty, ApiPropertyOptional, ApiSchema, PartialType } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { CONSUMPTION_UNITS } from "../../consumption/dto/consumption.dto.js";
import { IsVisibleTo, MARKET_ROLES, type MarketRoleName } from "../../common/visible-to.js";
import { OfferPartyDto, PLAN_RISKS, type PlanRiskName } from "../../offers/dto/offer.dto.js";

/** DRAFT: saved under My produce, not on the market yet. OPEN: takes requests. CLOSED: off the market. */
export const FARM_LAND_STATUSES = ["DRAFT", "OPEN", "CLOSED"] as const;
export type FarmLandStatusName = (typeof FARM_LAND_STATUSES)[number];
/** What a farmer sets: OPEN puts the land on the market (or back on it), CLOSED takes it off. */
export const MARKET_LAND_STATUSES = ["OPEN", "CLOSED"] as const satisfies readonly FarmLandStatusName[];
export const AREA_UNITS = ["acre", "perch", "hectare"] as const;
export const LAND_REQUEST_STATUSES = ["PENDING", "ACCEPTED", "REJECTED", "WITHDRAWN", "CANCELLED"] as const;
export type LandRequestStatusName = (typeof LAND_REQUEST_STATUSES)[number];
const CROP_STATUSES = ["PLANNED", "PLANTED", "GROWING", "HARVESTED", "FAILED"] as const;
const PARTY_ROLES = ["BUYER", "SELLER", "SUPPLIER"] as const;
const REQUEST_PURPOSES = ["DEMAND", "ORDER", "STOCK"] as const;

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);
const trimAll = ({ value }: { value: unknown }) =>
  Array.isArray(value) ? [...new Set(value.map((v) => (typeof v === "string" ? v.trim() : v)).filter((v) => v !== ""))] : value;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({
  name: "CreateFarmLandRequest",
  description: "Empty land you can grow on, what it's like and what it suits. Saved as a draft; put it on the market with PATCH status OPEN.",
})
export class CreateFarmLandDto {
  @ApiProperty({ example: "North field", maxLength: 100 })
  @MaxLength(100, { message: "Name can be at most 100 characters." })
  @MinLength(1, { message: "Name the land." })
  @IsString({ message: "Name the land." })
  @Transform(trim)
  name: string;

  @ApiProperty({ example: "Nuwara Eliya, near the lake road", maxLength: 100, description: "Where it is." })
  @MaxLength(100, { message: "Location can be at most 100 characters." })
  @MinLength(1, { message: "Enter where the land is." })
  @IsString({ message: "Enter where the land is." })
  @Transform(trim)
  location: string;

  @ApiPropertyOptional({ format: "uuid", nullable: true, type: String, description: "One of your saved locations (see /api/locations)." })
  @IsOptional()
  @IsUUID("all", { message: "Choose one of your saved locations." })
  userLocationId?: string | null;

  @ApiProperty({ example: 2, description: "How big it is, in areaUnit (up to 3 decimals)." })
  @Max(999_999_999, { message: "Area is too large." })
  @Min(0.001, { message: "Area must be more than 0." })
  @IsNumber({ maxDecimalPlaces: 3 }, { message: "Enter the area (up to 3 decimals)." })
  area: number;

  @ApiProperty({ enum: AREA_UNITS, example: "acre" })
  @IsIn(AREA_UNITS, { message: `Area unit must be one of: ${AREA_UNITS.join(", ")}.` })
  areaUnit: string;

  @ApiPropertyOptional({ example: "Loamy", maxLength: 100, nullable: true, type: String })
  @IsOptional()
  @MaxLength(100, { message: "Soil type can be at most 100 characters." })
  @IsString({ message: "Soil type must be text." })
  @Transform(trim)
  soilType?: string | null;

  @ApiPropertyOptional({ example: "Well and rain", maxLength: 100, nullable: true, type: String })
  @IsOptional()
  @MaxLength(100, { message: "Water source can be at most 100 characters." })
  @IsString({ message: "Water source must be text." })
  @Transform(trim)
  waterSource?: string | null;

  @ApiProperty({ type: [String], example: ["Carrots", "Beans", "Leeks"], description: "Crops you can grow here." })
  @MaxLength(100, { each: true, message: "Each crop can be at most 100 characters." })
  @IsString({ each: true, message: "Each crop must be text." })
  @ArrayMaxSize(30, { message: "List at most 30 crops." })
  @IsArray({ message: "List the crops you can grow here." })
  @Transform(trimAll)
  suitableCrops: string[];

  @ApiProperty({ example: "2027-01-05", description: "First day the land is free to plant (YYYY-MM-DD)." })
  @IsDateString({ strict: true }, { message: "Choose a valid available-from date." })
  @Matches(DATE, { message: "Choose a valid available-from date." })
  availableFrom: string;

  @ApiPropertyOptional({ example: "2027-06-30", nullable: true, type: String, description: "Last day it's free (YYYY-MM-DD)." })
  @IsOptional()
  @IsDateString({ strict: true }, { message: "Choose a valid available-until date." })
  @Matches(DATE, { message: "Choose a valid available-until date." })
  availableUntil?: string | null;

  @ApiPropertyOptional({ maxLength: 500, nullable: true, type: String })
  @IsOptional()
  @MaxLength(500, { message: "Notes can be at most 500 characters." })
  @IsString({ message: "Notes must be text." })
  @Transform(trim)
  notes?: string | null;
}

@ApiSchema({
  name: "UpdateFarmLandRequest",
  description: "Fields to change; omitted fields stay as they are. status OPEN puts the land on the market (CLOSED takes it off and cancels its pending requests).",
})
export class UpdateFarmLandDto extends PartialType(CreateFarmLandDto) {
  @ApiPropertyOptional({ enum: MARKET_LAND_STATUSES })
  @IsOptional()
  @IsIn(MARKET_LAND_STATUSES, { message: "Status must be OPEN or CLOSED." })
  status?: (typeof MARKET_LAND_STATUSES)[number];

  @ApiPropertyOptional({ enum: MARKET_ROLES, isArray: true, description: "Who sees it on the market." })
  @IsOptional()
  @IsVisibleTo()
  visibleTo?: MarketRoleName[];
}

@ApiSchema({
  name: "SendLandRequestRequest",
  description:
    "Ask a farmer to grow a crop for you on their land. Buyers: for one of your demands (demandId, portionId for portions). " +
    "Sellers and suppliers: for one of your orders (orderId), a stock demand (demandId) or your own stock (neither).",
})
export class SendLandRequestDto {
  @ApiProperty({ format: "uuid", description: "Open land from the market (see /api/farm-lands)." })
  @IsUUID("all", { message: "Choose land from the market." })
  landId: string;

  @ApiProperty({ example: "Carrots", maxLength: 100, description: "The crop you want grown." })
  @MaxLength(100, { message: "Product can be at most 100 characters." })
  @MinLength(1, { message: "Enter the crop you want." })
  @IsString({ message: "Enter the crop you want." })
  @Transform(trim)
  product: string;

  @ApiProperty({ enum: CONSUMPTION_UNITS, example: "kg" })
  @IsIn(CONSUMPTION_UNITS, { message: `Unit must be one of: ${CONSUMPTION_UNITS.join(", ")}.` })
  unit: string;

  @ApiProperty({ example: 500, description: "How much you want, up to what your demand (or order) still needs." })
  @Max(999_999_999, { message: "Quantity is too large." })
  @Min(0.001, { message: "Quantity must be more than 0." })
  @IsNumber({ maxDecimalPlaces: 3 }, { message: "Enter the quantity (up to 3 decimals)." })
  quantity: number;

  @ApiProperty({ example: 180, description: "The price you offer, LKR per unit." })
  @Max(999_999_999, { message: "Price is too large." })
  @Min(0, { message: "Price can't be negative." })
  @IsNumber({ maxDecimalPlaces: 2 }, { message: "Enter the price (up to 2 decimals)." })
  unitPrice: number;

  @ApiProperty({ example: "2027-04-15", description: "Day you want the harvest delivered (YYYY-MM-DD)." })
  @IsDateString({ strict: true }, { message: "Choose a valid needed-by date." })
  @Matches(DATE, { message: "Choose a valid needed-by date." })
  neededBy: string;

  @ApiPropertyOptional({ format: "uuid", description: "Buyers (required): one of your demands, in this unit." })
  @IsOptional()
  @IsUUID("all", { message: "Choose one of your demands." })
  demandId?: string;

  @ApiPropertyOptional({ format: "uuid", description: "Required when the demand is filled in portions: one of its portions." })
  @IsOptional()
  @IsUUID("all", { message: "Choose one of the demand's portions." })
  portionId?: string;

  @ApiPropertyOptional({ format: "uuid", description: "Sellers and suppliers: one of your open orders, in this unit." })
  @IsOptional()
  @IsUUID("all", { message: "Choose one of your orders." })
  orderId?: string;

  @ApiPropertyOptional({ example: "Organic, please", maxLength: 500 })
  @IsOptional()
  @MaxLength(500, { message: "Notes can be at most 500 characters." })
  @IsString({ message: "Notes must be text." })
  @Transform(trim)
  notes?: string;
}

@ApiSchema({
  name: "AcceptLandRequestRequest",
  description:
    "When you'll grow it. Accepting plans the crop on the land (a produce plan) with an accepted pre-harvest deal for the requester.",
})
export class AcceptLandRequestDto {
  @ApiPropertyOptional({ example: 600, description: "How much you expect to harvest; at least what was requested (the default)." })
  @IsOptional()
  @Max(999_999_999, { message: "Quantity is too large." })
  @Min(0.001, { message: "Quantity must be more than 0." })
  @IsNumber({ maxDecimalPlaces: 3 }, { message: "Enter the expected quantity (up to 3 decimals)." })
  expectedQuantity?: number;

  @ApiPropertyOptional({ example: "2027-01-10", nullable: true, type: String, description: "When you plan to plant it (YYYY-MM-DD)." })
  @IsOptional()
  @IsDateString({ strict: true }, { message: "Choose a valid planting date." })
  @Matches(DATE, { message: "Choose a valid planting date." })
  plantingDate?: string | null;

  @ApiProperty({ example: "2027-04-01", description: "First day you expect to harvest (YYYY-MM-DD)." })
  @IsDateString({ strict: true }, { message: "Choose a valid harvest date." })
  @Matches(DATE, { message: "Choose a valid harvest date." })
  harvestFrom: string;

  @ApiPropertyOptional({ example: "2027-04-20", nullable: true, type: String })
  @IsOptional()
  @IsDateString({ strict: true }, { message: "Choose a valid harvest-until date." })
  @Matches(DATE, { message: "Choose a valid harvest-until date." })
  harvestUntil?: string | null;
}

@ApiSchema({ name: "RejectLandRequestRequest" })
export class RejectLandRequestDto {
  @ApiPropertyOptional({ example: "The land is already promised", maxLength: 300, description: "Shown to the requester." })
  @IsOptional()
  @MaxLength(300, { message: "The reason can be at most 300 characters." })
  @IsString({ message: "The reason must be text." })
  @Transform(trim)
  reason?: string;
}

@ApiSchema({ name: "FarmLandPlan", description: "A crop planned on the land." })
export class FarmLandPlanDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ example: "Carrots" })
  product: string;

  @ApiProperty({ example: "kg" })
  unit: string;

  @ApiProperty({ example: 500 })
  expectedQuantity: number;

  @ApiProperty({ enum: CROP_STATUSES, enumName: "ProducePlanStatus" })
  status: (typeof CROP_STATUSES)[number];

  @ApiProperty({ format: "date" })
  harvestFrom: string;
}

@ApiSchema({ name: "FarmLand" })
export class FarmLandDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ format: "uuid" })
  posterId: string;

  @ApiProperty({ type: OfferPartyDto })
  postedBy: OfferPartyDto;

  @ApiProperty({ example: "North field" })
  name: string;

  @ApiProperty({ example: "Nuwara Eliya" })
  location: string;

  @ApiProperty({ format: "uuid", nullable: true, type: String })
  userLocationId: string | null;

  @ApiProperty({ type: String, nullable: true, description: "The saved location's district, when one is linked." })
  district: string | null;

  @ApiProperty({ example: 2 })
  area: number;

  @ApiProperty({ enum: AREA_UNITS })
  areaUnit: string;

  @ApiProperty({ type: String, nullable: true })
  soilType: string | null;

  @ApiProperty({ type: String, nullable: true })
  waterSource: string | null;

  @ApiProperty({ type: [String] })
  suitableCrops: string[];

  @ApiProperty({ format: "date" })
  availableFrom: string;

  @ApiProperty({ format: "date", nullable: true, type: String })
  availableUntil: string | null;

  @ApiProperty({ type: String, nullable: true })
  notes: string | null;

  @ApiProperty({ enum: FARM_LAND_STATUSES, enumName: "FarmLandStatus" })
  status: FarmLandStatusName;

  @ApiProperty({ enum: MARKET_ROLES, isArray: true })
  visibleTo: MarketRoleName[];

  @ApiProperty({ description: "Requests waiting for the farmer's answer (the farmer's own lands only; 0 on the market)." })
  pendingRequests: number;

  @ApiProperty({ type: [FarmLandPlanDto], description: "Crops planned on it from accepted requests (the farmer's own lands only)." })
  plans: FarmLandPlanDto[];

  @ApiProperty({ format: "date-time" })
  createdAt: string;

  @ApiProperty({ format: "date-time" })
  updatedAt: string;
}

@ApiSchema({ name: "LandRequest" })
export class LandRequestDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ enum: LAND_REQUEST_STATUSES, enumName: "LandRequestStatus" })
  status: LandRequestStatusName;

  @ApiProperty({ format: "uuid", nullable: true, type: String })
  landId: string | null;

  @ApiProperty({ example: "North field" })
  landName: string;

  @ApiProperty({ format: "uuid" })
  requesterId: string;

  @ApiProperty({ type: OfferPartyDto })
  requester: OfferPartyDto;

  @ApiProperty({ enum: PARTY_ROLES })
  requesterRole: (typeof PARTY_ROLES)[number];

  @ApiProperty({ type: OfferPartyDto })
  poster: OfferPartyDto;

  @ApiProperty({ example: "Carrots" })
  product: string;

  @ApiProperty({ example: "kg" })
  unit: string;

  @ApiProperty({ example: 500 })
  quantity: number;

  @ApiProperty({ example: 180 })
  unitPrice: number;

  @ApiProperty({ format: "date" })
  neededBy: string;

  @ApiProperty({ type: String, nullable: true })
  notes: string | null;

  @ApiProperty({ enum: REQUEST_PURPOSES, description: "A demand, an order, or the requester's own stock." })
  purpose: (typeof REQUEST_PURPOSES)[number];

  @ApiProperty({ format: "uuid", nullable: true, type: String })
  demandId: string | null;

  @ApiProperty({ format: "uuid", nullable: true, type: String })
  portionId: string | null;

  @ApiProperty({ format: "uuid", nullable: true, type: String })
  orderId: string | null;

  @ApiProperty({ type: String, nullable: true })
  rejectReason: string | null;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "Once accepted: the crop plan on the land." })
  producePlanId: string | null;

  @ApiProperty({ enum: CROP_STATUSES, nullable: true, description: "Once accepted: the crop's status." })
  planStatus: (typeof CROP_STATUSES)[number] | null;

  @ApiProperty({ format: "date", nullable: true, type: String, description: "Once accepted: when the harvest is expected." })
  harvestFrom: string | null;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "Once accepted: the deal (an offer request on the plan's offer)." })
  offerRequestId: string | null;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "Once accepted: the farmer's order for the deal, when there is one." })
  dealOrderId: string | null;

  @ApiProperty({ enum: PLAN_RISKS, nullable: true, description: "The crop failed or came in short of what was sold (see D3)." })
  planRisk: PlanRiskName | null;

  @ApiProperty({ format: "date-time", nullable: true, type: String })
  decidedAt: string | null;

  @ApiProperty({ format: "date-time" })
  createdAt: string;
}
