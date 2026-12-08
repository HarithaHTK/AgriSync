import { ApiProperty, ApiPropertyOptional, ApiSchema, OmitType, PartialType } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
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
  ValidateNested,
} from "class-validator";
import { CONSUMPTION_PERIODS, CONSUMPTION_UNITS, type ConsumptionPeriodName } from "../../consumption/dto/consumption.dto.js";

export const DEMAND_FULFILLMENTS = ["AT_ONCE", "PORTIONS"] as const;
export type DemandFulfillmentName = (typeof DEMAND_FULFILLMENTS)[number];

export const DEMAND_STATUSES = ["PENDING", "PARTIAL", "FULFILLED", "OVER"] as const;
export type DemandStatusName = (typeof DEMAND_STATUSES)[number];

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({ name: "DemandPortionRequest", description: "How much is needed by one day inside the demand's period." })
export class DemandPortionInputDto {
  @ApiProperty({ example: "2026-12-02", description: "Day this portion is needed by (YYYY-MM-DD), inside the demand's period." })
  @IsDateString({ strict: true }, { message: "Choose a valid date for each portion." })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Choose a valid date for each portion." })
  dueDate: string;

  @ApiProperty({ example: 25, description: "Quantity in the demand's unit (up to 3 decimals)." })
  @Max(999_999_999, { message: "A portion quantity is too large." })
  @Min(0.001, { message: "Each portion needs a quantity above 0." })
  @IsNumber({ maxDecimalPlaces: 3 }, { message: "Enter each portion's quantity (up to 3 decimals)." })
  quantity: number;
}

@ApiSchema({ name: "CreateDemandRequest" })
export class CreateDemandDto {
  @ApiProperty({ format: "uuid", description: "One of your products (see /api/products)." })
  @IsUUID("all", { message: "Choose one of your products." })
  productId: string;

  @ApiProperty({ enum: CONSUMPTION_PERIODS, enumName: "ConsumptionPeriod", example: "WEEKLY" })
  @IsIn(CONSUMPTION_PERIODS, { message: "Choose daily, weekly or monthly." })
  period: ConsumptionPeriodName;

  @ApiProperty({
    example: "2026-11-30",
    description:
      "YYYY-MM-DD. Daily: the day. Weekly: the first of the 7 days it covers (any weekday). Monthly: any day " +
      "in the month (stored against the 1st). Future periods are allowed.",
  })
  @IsDateString({ strict: true }, { message: "Choose a valid date." })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Choose a valid date." })
  date: string;

  @ApiProperty({ example: 100, description: "Total quantity needed over the period (up to 3 decimals)." })
  @Max(999_999_999, { message: "Quantity is too large." })
  @Min(0.001, { message: "Quantity must be more than 0." })
  @IsNumber({ maxDecimalPlaces: 3 }, { message: "Enter the quantity (up to 3 decimals)." })
  quantity: number;

  @ApiProperty({ enum: CONSUMPTION_UNITS, example: "kg" })
  @IsIn(CONSUMPTION_UNITS, { message: `Unit must be one of: ${CONSUMPTION_UNITS.join(", ")}.` })
  unit: string;

  @ApiProperty({
    enum: DEMAND_FULFILLMENTS,
    enumName: "DemandFulfillment",
    description: "AT_ONCE: the whole quantity in one go. PORTIONS (weekly/monthly only): split into the portions you give.",
  })
  @IsIn(DEMAND_FULFILLMENTS, { message: "Choose at once or in portions." })
  fulfillment: DemandFulfillmentName;

  @ApiPropertyOptional({
    type: [DemandPortionInputDto],
    maxItems: 31,
    description: "Required for PORTIONS: one per day, inside the period, adding up to the quantity. Ignored for AT_ONCE.",
  })
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => DemandPortionInputDto)
  @ArrayMaxSize(31, { message: "Add at most 31 portions." })
  @IsArray({ message: "Portions must be a list." })
  portions?: DemandPortionInputDto[];

  @ApiPropertyOptional({ example: "For the December planting", maxLength: 500 })
  @IsOptional()
  @MaxLength(500, { message: "Notes can be at most 500 characters." })
  @IsString({ message: "Notes must be text." })
  @Transform(trim)
  notes?: string;
}

@ApiSchema({
  name: "UpdateDemandRequest",
  description:
    "Fields to change; omitted fields stay as they are. The product can't change. Sending portions replaces them " +
    "(supplies stay linked to portions whose day is kept).",
})
export class UpdateDemandDto extends PartialType(OmitType(CreateDemandDto, ["productId"] as const)) {}

@ApiSchema({ name: "ListDemandsQuery" })
export class ListDemandsQueryDto {
  @ApiPropertyOptional({ enum: CONSUMPTION_PERIODS, enumName: "ConsumptionPeriod" })
  @IsOptional()
  @IsIn(CONSUMPTION_PERIODS, { message: "period must be DAILY, WEEKLY or MONTHLY." })
  period?: ConsumptionPeriodName;
}

@ApiSchema({ name: "DemandPortion" })
export class DemandPortionDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ format: "date", example: "2026-12-02" })
  dueDate: string;

  @ApiProperty({ example: 25 })
  quantity: number;

  @ApiProperty({ example: 10, description: "Quantity marked SUPPLIED against this portion." })
  supplied: number;

  @ApiProperty({ example: 25, description: "Quantity arranged for this portion: every supply except CANCELLED ones." })
  committed: number;

  @ApiProperty({ example: 0, description: "What this portion still has no supplier for: quantity − committed, never below 0." })
  notArranged: number;
}

@ApiSchema({
  name: "Demand",
  description: "How much of a product you need over a day, week or month, and how much has been supplied so far.",
})
export class DemandDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "Null if the product was deleted." })
  productId: string | null;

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

  @ApiProperty({ example: 100 })
  quantity: number;

  @ApiProperty({ example: "kg" })
  unit: string;

  @ApiProperty({ enum: DEMAND_FULFILLMENTS, enumName: "DemandFulfillment" })
  fulfillment: DemandFulfillmentName;

  @ApiProperty({ type: [DemandPortionDto], description: "Empty for AT_ONCE demands; ordered by day." })
  portions: DemandPortionDto[];

  @ApiProperty({ nullable: true, type: String })
  notes: string | null;

  @ApiProperty({ example: 40, description: "Quantity marked SUPPLIED (delivered)." })
  supplied: number;

  @ApiProperty({ example: 30, description: "Quantity in AGREED supplies." })
  agreed: number;

  @ApiProperty({ example: 10, description: "Quantity in PENDING supplies." })
  pending: number;

  @ApiProperty({ example: 80, description: "supplied + agreed + pending: everything arranged except CANCELLED supplies." })
  committed: number;

  @ApiProperty({ example: 20, description: "What still has no supplier: quantity − committed, never below 0." })
  notArranged: number;

  @ApiProperty({
    enum: DEMAND_STATUSES,
    enumName: "DemandStatus",
    description: "From SUPPLIED supplies only. PENDING: nothing supplied. PARTIAL: some. FULFILLED: exactly the quantity. OVER: more than needed.",
  })
  status: DemandStatusName;

  @ApiProperty({ format: "date-time" })
  createdAt: string;
}
