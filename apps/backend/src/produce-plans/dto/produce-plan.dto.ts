import { ApiProperty, ApiPropertyOptional, ApiSchema, PartialType } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsBoolean, IsDateString, IsIn, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from "class-validator";
import { CONSUMPTION_UNITS } from "../../consumption/dto/consumption.dto.js";
import { PRODUCE_OFFER_STATUSES, type ProduceOfferStatusName } from "../../offers/dto/offer.dto.js";

/** PLANNED → PLANTED → GROWING → HARVESTED (into stock as a lot), or FAILED. */
export const PRODUCE_PLAN_STATUSES = ["PLANNED", "PLANTED", "GROWING", "HARVESTED", "FAILED"] as const;
export type ProducePlanStatusName = (typeof PRODUCE_PLAN_STATUSES)[number];

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({ name: "CreateProducePlanRequest", description: "What you plan to grow, how much, and when you expect to harvest it." })
export class CreateProducePlanDto {
  @ApiProperty({ example: "Tomatoes", maxLength: 100 })
  @MaxLength(100, { message: "Product can be at most 100 characters." })
  @MinLength(1, { message: "Enter the product." })
  @IsString({ message: "Enter the product." })
  @Transform(trim)
  product: string;

  @ApiProperty({ enum: CONSUMPTION_UNITS, example: "kg" })
  @IsIn(CONSUMPTION_UNITS, { message: `Unit must be one of: ${CONSUMPTION_UNITS.join(", ")}.` })
  unit: string;

  @ApiProperty({ example: 500, description: "How much you expect to harvest (up to 3 decimals)." })
  @Max(999_999_999, { message: "Quantity is too large." })
  @Min(0.001, { message: "Quantity must be more than 0." })
  @IsNumber({ maxDecimalPlaces: 3 }, { message: "Enter the expected quantity (up to 3 decimals)." })
  expectedQuantity: number;

  @ApiPropertyOptional({ example: "2026-12-10", nullable: true, type: String, description: "When you plan to plant it (YYYY-MM-DD)." })
  @IsOptional()
  @IsDateString({ strict: true }, { message: "Choose a valid planting date." })
  @Matches(DATE, { message: "Choose a valid planting date." })
  plantingDate?: string | null;

  @ApiProperty({ example: "2027-03-01", description: "First day you expect to harvest (YYYY-MM-DD)." })
  @IsDateString({ strict: true }, { message: "Choose a valid harvest date." })
  @Matches(DATE, { message: "Choose a valid harvest date." })
  harvestFrom: string;

  @ApiPropertyOptional({ example: "2027-03-20", nullable: true, type: String, description: "Last day of the expected harvest (YYYY-MM-DD)." })
  @IsOptional()
  @IsDateString({ strict: true }, { message: "Choose a valid harvest-until date." })
  @Matches(DATE, { message: "Choose a valid harvest-until date." })
  harvestUntil?: string | null;

  @ApiPropertyOptional({ example: "North field", maxLength: 100, description: "Field or plot." })
  @IsOptional()
  @MaxLength(100, { message: "Location can be at most 100 characters." })
  @IsString({ message: "Location must be text." })
  @Transform(trim)
  location?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @MaxLength(500, { message: "Notes can be at most 500 characters." })
  @IsString({ message: "Notes must be text." })
  @Transform(trim)
  notes?: string;
}

@ApiSchema({
  name: "UpdateProducePlanRequest",
  description: "Fields to change; omitted fields stay as they are. A harvested plan can't change, and its unit can't change once it's on the market.",
})
export class UpdateProducePlanDto extends PartialType(CreateProducePlanDto) {}

@ApiSchema({
  name: "UpdateProducePlanStatusRequest",
  description:
    "Where the crop is now. PLANNED, PLANTED and GROWING can move back and forth; HARVESTED puts the harvest into your stock as a lot " +
    "(awaiting its quality check) and is final; FAILED closes its offers on the market.",
})
export class UpdateProducePlanStatusDto {
  @ApiProperty({ enum: PRODUCE_PLAN_STATUSES, enumName: "ProducePlanStatus" })
  @IsIn(PRODUCE_PLAN_STATUSES, { message: "Choose the crop's status." })
  status: ProducePlanStatusName;

  @ApiPropertyOptional({ example: "Flowering", maxLength: 200, description: "A short update, shown with the status." })
  @IsOptional()
  @MaxLength(200, { message: "The note can be at most 200 characters." })
  @IsString({ message: "The note must be text." })
  @Transform(trim)
  note?: string;

  @ApiPropertyOptional({ example: "2026-12-10", description: "PLANTED: the day it was planted. HARVESTED: the day it was harvested. Default today." })
  @IsOptional()
  @IsDateString({ strict: true }, { message: "Choose a valid date." })
  @Matches(DATE, { message: "Choose a valid date." })
  date?: string;

  @ApiPropertyOptional({ example: 480, description: "HARVESTED: how much you harvested (default: the expected quantity)." })
  @IsOptional()
  @Max(999_999_999, { message: "Quantity is too large." })
  @Min(0.001, { message: "Quantity must be more than 0." })
  @IsNumber({ maxDecimalPlaces: 3 }, { message: "Enter how much you harvested (up to 3 decimals)." })
  harvestedQuantity?: number;

  @ApiPropertyOptional({
    description: "HARVESTED: confirm a harvest smaller than what was already sold before harvest (otherwise 409). Those deals are flagged SHORTFALL.",
  })
  @IsOptional()
  @IsBoolean({ message: "confirmShortfall must be true or false." })
  confirmShortfall?: boolean;
}

@ApiSchema({ name: "ProducePlanOffer", description: "A market post made from a produce plan." })
export class ProducePlanOfferDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ enum: PRODUCE_OFFER_STATUSES }) status: ProduceOfferStatusName;
  @ApiProperty() quantity: number;
  @ApiProperty() unitPrice: number;
  @ApiProperty({ description: "What can still be requested." }) available: number;
  @ApiProperty({ description: "Quantity in accepted requests." }) taken: number;
  @ApiProperty() pendingRequests: number;
}

@ApiSchema({ name: "ProducePlanLot", description: "The stock lot a harvest became." })
export class ProducePlanLotDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ example: "LOT-20270301-AB12" }) code: string;
}

@ApiSchema({ name: "ProducePlan", description: "A supplier's plan to grow a product, and where the crop is now." })
export class ProducePlanDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ format: "uuid", type: String, nullable: true, description: "Your product of the same name, if you have one." }) productId: string | null;
  @ApiProperty({ example: "Tomatoes" }) product: string;
  @ApiProperty({ type: String, nullable: true }) category: string | null;
  @ApiProperty({ example: "kg" }) unit: string;
  @ApiProperty() expectedQuantity: number;
  @ApiProperty({ format: "date", type: String, nullable: true }) plantingDate: string | null;
  @ApiProperty({ format: "date" }) harvestFrom: string;
  @ApiProperty({ format: "date", type: String, nullable: true }) harvestUntil: string | null;
  @ApiProperty({ type: String, nullable: true }) location: string | null;
  @ApiProperty({ format: "uuid", type: String, nullable: true, description: "Your listed land it grows on, when it was planned by accepting a request for that land." })
  farmLandId: string | null;
  @ApiProperty({ type: String, nullable: true }) notes: string | null;
  @ApiProperty({ enum: PRODUCE_PLAN_STATUSES, enumName: "ProducePlanStatus" }) status: ProducePlanStatusName;
  @ApiProperty({ type: String, nullable: true }) statusNote: string | null;
  @ApiProperty({ format: "date-time", type: String, nullable: true }) statusUpdatedAt: string | null;
  @ApiProperty({ type: Number, nullable: true }) harvestedQuantity: number | null;
  @ApiProperty({ format: "date", type: String, nullable: true }) harvestedAt: string | null;
  @ApiProperty({ type: ProducePlanLotDto, nullable: true }) lot: ProducePlanLotDto | null;
  @ApiProperty({ description: "How much of the harvest buyers and sellers already committed to (accepted requests on its offers)." }) committed: number;
  @ApiProperty({ enum: ["FAILED", "SHORTFALL"], nullable: true, type: String, description: "Deals on this crop are at risk: it failed, or was harvested short of what was committed." })
  risk: "FAILED" | "SHORTFALL" | null;
  @ApiProperty({ type: [ProducePlanOfferDto] }) offers: ProducePlanOfferDto[];
  @ApiProperty({ format: "date-time" }) createdAt: string;
  @ApiProperty({ format: "date-time" }) updatedAt: string;
}

@ApiSchema({ name: "ProduceProductInsight", description: "One product's produce plans at a glance, in its unit." })
export class ProduceProductInsightDto {
  @ApiProperty({ example: "Tomatoes" }) product: string;
  @ApiProperty({ example: "kg" }) unit: string;
  @ApiProperty({ description: "Plans for this product, in any status." }) plans: number;
  @ApiProperty({ description: "Plans still to harvest (planned, planted or growing)." }) growing: number;
  @ApiProperty() harvested: number;
  @ApiProperty() failed: number;
  @ApiProperty({ description: "Plans whose deals are at risk (failed, or harvested short of what was committed)." }) atRisk: number;
  @ApiProperty({ description: "Expected quantity of the plans still to harvest." }) expected: number;
  @ApiProperty({ description: "Of that, what buyers and sellers already committed to." }) committed: number;
  @ApiProperty({ description: "Expected but not yet committed to anyone." }) uncommitted: number;
  @ApiProperty({ description: "Still available on your open market posts made from these plans." }) onMarket: number;
  @ApiProperty({ description: "Quantity harvested so far." }) harvestedQuantity: number;
  @ApiProperty({ type: Number, nullable: true, description: "Harvested as a % of what those plans expected; null before any harvest." })
  yieldPct: number | null;
  @ApiProperty({ format: "date", type: String, nullable: true, description: "Earliest harvest start among plans still to harvest." })
  nextHarvest: string | null;
}

@ApiSchema({ name: "ProduceOutlookItem" })
export class ProduceOutlookItemDto {
  @ApiProperty() product: string;
  @ApiProperty() unit: string;
  @ApiProperty({ description: "Expected quantity whose harvest starts this week." }) expected: number;
  @ApiProperty({ description: "Of that, what's committed." }) committed: number;
}

@ApiSchema({ name: "ProduceOutlookWeek" })
export class ProduceOutlookWeekDto {
  @ApiProperty({ format: "date", description: "First day of the week (weeks start today, Sri Lanka time)." }) weekStart: string;
  @ApiProperty({ type: [ProduceOutlookItemDto] }) items: ProduceOutlookItemDto[];
}

@ApiSchema({ name: "ProduceStatusCounts", description: "How many of your plans are in each status." })
export class ProduceStatusCountsDto {
  @ApiProperty() PLANNED: number;
  @ApiProperty() PLANTED: number;
  @ApiProperty() GROWING: number;
  @ApiProperty() HARVESTED: number;
  @ApiProperty() FAILED: number;
}

@ApiSchema({ name: "ProduceInsights", description: "A supplier's produce at a glance, worked out from their produce plans." })
export class ProduceInsightsDto {
  @ApiProperty({ type: [ProduceProductInsightDto], description: "Per product and unit, most expected first." }) products: ProduceProductInsightDto[];
  @ApiProperty({ type: ProduceStatusCountsDto }) statuses: ProduceStatusCountsDto;
  @ApiProperty({
    type: [ProduceOutlookWeekDto],
    description: "The next 8 weeks: what comes to harvest each week. A crop still growing past its harvest start counts in the first week.",
  })
  outlook: ProduceOutlookWeekDto[];
}
