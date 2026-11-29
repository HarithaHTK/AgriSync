import { ApiProperty, ApiPropertyOptional, ApiSchema } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsNumber,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";

export const CONSUMPTION_PERIODS = ["DAILY", "WEEKLY", "MONTHLY"] as const;
export type ConsumptionPeriodName = (typeof CONSUMPTION_PERIODS)[number];

export const CONSUMPTION_UNITS = ["kg", "g", "L", "ml", "units", "packs"] as const;

export const ROW_SOURCES = ["ENTERED", "CALCULATED"] as const;

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({ name: "ConsumptionItem", description: "One product used during the period." })
export class ConsumptionItemDto {
  @ApiProperty({ example: "Urea fertilizer" })
  @Transform(trim)
  @MaxLength(100, { message: "Product name must be at most 100 characters." })
  @MinLength(1, { message: "Enter a product name." })
  @IsString({ message: "Enter a product name." })
  product: string;

  @ApiProperty({ example: 2.5, description: "Amount used, greater than 0 (up to 3 decimals)." })
  @Max(999_999_999, { message: "Quantity is too large." })
  @Min(0.001, { message: "Quantity must be greater than 0." })
  @IsNumber({ maxDecimalPlaces: 3 }, { message: "Enter a quantity (up to 3 decimals)." })
  quantity: number;

  @ApiProperty({ enum: CONSUMPTION_UNITS, example: "kg" })
  @IsIn(CONSUMPTION_UNITS, { message: `Unit must be one of: ${CONSUMPTION_UNITS.join(", ")}.` })
  unit: string;

  @ApiProperty({ example: 1250, description: "Money spent in LKR (up to 2 decimals)." })
  @Max(9_999_999_999, { message: "Amount spent is too large." })
  @Min(0, { message: "Amount spent can't be negative." })
  @IsNumber({ maxDecimalPlaces: 2 }, { message: "Enter the amount spent (up to 2 decimals)." })
  amountSpent: number;
}

@ApiSchema({ name: "CreateConsumptionRequest" })
export class CreateConsumptionDto {
  @ApiProperty({ enum: CONSUMPTION_PERIODS, enumName: "ConsumptionPeriod", example: "DAILY" })
  @IsIn(CONSUMPTION_PERIODS, { message: "Choose daily, weekly or monthly." })
  period: ConsumptionPeriodName;

  @ApiProperty({
    example: "2026-11-29",
    description:
      "Any day in the period (YYYY-MM-DD). Weekly records are stored against that week's Monday, " +
      "monthly records against the 1st of the month. Periods starting in the future are rejected.",
  })
  @IsDateString({ strict: true }, { message: "Choose a valid date." })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Choose a valid date." })
  date: string;

  @ApiProperty({ type: [ConsumptionItemDto], minItems: 1, maxItems: 50 })
  @ValidateNested({ each: true })
  @Type(() => ConsumptionItemDto)
  @ArrayMaxSize(50, { message: "Add at most 50 products at a time." })
  @ArrayMinSize(1, { message: "Add at least one product." })
  @IsArray({ message: "Add at least one product." })
  items: ConsumptionItemDto[];
}

@ApiSchema({ name: "ListConsumptionQuery" })
export class ListConsumptionQueryDto {
  @ApiProperty({ enum: CONSUMPTION_PERIODS, enumName: "ConsumptionPeriod" })
  @IsIn(CONSUMPTION_PERIODS, { message: "period must be DAILY, WEEKLY or MONTHLY." })
  period: ConsumptionPeriodName;
}

@ApiSchema({
  name: "ConsumptionRow",
  description:
    "A row in the consumption tables. ENTERED rows are records the user added; CALCULATED rows are " +
    "rolled up by the system from complete weeks (7 daily days) or complete months.",
})
export class ConsumptionRowDto {
  @ApiPropertyOptional({ format: "uuid", nullable: true, type: String, description: "Null for calculated rows." })
  id: string | null;

  @ApiProperty({ enum: ROW_SOURCES, enumName: "ConsumptionRowSource" })
  source: (typeof ROW_SOURCES)[number];

  @ApiProperty({ enum: CONSUMPTION_PERIODS, enumName: "ConsumptionPeriod" })
  period: ConsumptionPeriodName;

  @ApiProperty({ format: "date", example: "2026-11-23" })
  periodStart: string;

  @ApiProperty({ format: "date", example: "2026-11-29", description: "Inclusive." })
  periodEnd: string;

  @ApiProperty({ example: "Urea fertilizer" })
  product: string;

  @ApiProperty({ example: "kg" })
  unit: string;

  @ApiProperty({ example: 17.5 })
  quantity: number;

  @ApiProperty({ example: 8750, description: "LKR." })
  amountSpent: number;
}
