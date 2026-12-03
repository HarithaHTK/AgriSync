import { ApiProperty, ApiPropertyOptional, ApiSchema, OmitType, PartialType } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { CONSUMPTION_PERIODS, type ConsumptionPeriodName } from "../../consumption/dto/consumption.dto.js";
import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from "class-validator";

export const SUPPLY_STATUSES = ["PENDING", "AGREED", "SUPPLIED", "CANCELLED"] as const;
export type SupplyStatusName = (typeof SUPPLY_STATUSES)[number];

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({ name: "CreateSupplyRequest" })
export class CreateSupplyDto {
  @ApiProperty({ format: "uuid", description: "The demand this supply fills (see /api/demands)." })
  @IsUUID("all", { message: "Choose a demand." })
  demandId: string;

  @ApiPropertyOptional({
    format: "uuid",
    nullable: true,
    type: String,
    description:
      "Which of the demand's portions this fills. Required when the demand is filled in portions (several " +
      "suppliers can fill the same portion); leave out or null for demands filled at once.",
  })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID("all", { message: "Choose one of the demand's portions." })
  portionId?: string | null;

  @ApiPropertyOptional({
    format: "uuid",
    nullable: true,
    type: String,
    description: "One of your saved traders (a Trader contactId, see /api/traders). supplierName is still saved as the name on the supply.",
  })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID("all", { message: "Choose one of your suppliers." })
  supplierId?: string | null;

  @ApiProperty({ example: "Lanka Agro Suppliers", maxLength: 100 })
  @MaxLength(100, { message: "Supplier name can be at most 100 characters." })
  @IsNotEmpty({ message: "Enter the supplier's name." })
  @IsString({ message: "Enter the supplier's name." })
  @Transform(trim)
  supplierName: string;

  @ApiProperty({
    example: "2026-12-02",
    description: "Day it is expected (YYYY-MM-DD). Future days are fine until the supply is marked SUPPLIED.",
  })
  @IsDateString({ strict: true }, { message: "Choose a valid date." })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Choose a valid date." })
  date: string;

  @ApiProperty({ example: 40, description: "Quantity supplied, in the demand's unit (up to 3 decimals)." })
  @Max(999_999_999, { message: "Quantity is too large." })
  @Min(0.001, { message: "Quantity must be more than 0." })
  @IsNumber({ maxDecimalPlaces: 3 }, { message: "Enter the quantity (up to 3 decimals)." })
  quantity: number;

  @ApiPropertyOptional({ example: 150, nullable: true, type: Number, description: "LKR per unit, if known (up to 2 decimals)." })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Max(9_999_999_999, { message: "Unit price is too large." })
  @Min(0, { message: "Unit price can't be negative." })
  @IsNumber({ maxDecimalPlaces: 2 }, { message: "Enter the unit price (up to 2 decimals)." })
  unitPrice?: number | null;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @MaxLength(500, { message: "Notes can be at most 500 characters." })
  @IsString({ message: "Notes must be text." })
  @Transform(trim)
  notes?: string;
}

@ApiSchema({
  name: "UpdateSupplyRequest",
  description: "Fields to change; omitted fields stay as they are. The demand can't change.",
})
export class UpdateSupplyDto extends PartialType(OmitType(CreateSupplyDto, ["demandId"] as const)) {}

@ApiSchema({
  name: "UpdateSupplyStatusRequest",
  description:
    "SUPPLIED needs a unit price (sent here or already on the supply) and a day that isn't in the future; it adds a " +
    "daily consumption record (quantity × unit price) and logs that day's price. Moving away from SUPPLIED removes that record.",
})
export class UpdateSupplyStatusDto {
  @ApiProperty({ enum: SUPPLY_STATUSES, enumName: "SupplyStatus" })
  @IsIn(SUPPLY_STATUSES, { message: "Choose pending, agreed, supplied or cancelled." })
  status: SupplyStatusName;

  @ApiPropertyOptional({ example: "2026-11-29", description: "For SUPPLIED: the day it arrived (defaults to the supply's day)." })
  @IsOptional()
  @IsDateString({ strict: true }, { message: "Choose a valid date." })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Choose a valid date." })
  date?: string;

  @ApiPropertyOptional({ example: 150, description: "For SUPPLIED: LKR per unit, if not already on the supply." })
  @IsOptional()
  @Max(9_999_999_999, { message: "Unit price is too large." })
  @Min(0, { message: "Unit price can't be negative." })
  @IsNumber({ maxDecimalPlaces: 2 }, { message: "Enter the unit price (up to 2 decimals)." })
  unitPrice?: number;
}

@ApiSchema({ name: "ListSuppliesQuery" })
export class ListSuppliesQueryDto {
  @ApiPropertyOptional({ format: "uuid", description: "Only this demand's supplies." })
  @IsOptional()
  @IsUUID("all", { message: "demandId must be a UUID." })
  demandId?: string;
}

@ApiSchema({ name: "Supply", description: "An expected or completed delivery from a supplier against one of your demands." })
export class SupplyDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ format: "uuid" })
  demandId: string;

  @ApiProperty({ format: "uuid", nullable: true, type: String })
  portionId: string | null;

  @ApiProperty({ nullable: true, type: String, format: "date", description: "Due day of the linked portion." })
  portionDueDate: string | null;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "The demand's product; null if it was deleted." })
  productId: string | null;

  @ApiProperty({ example: "Urea fertilizer", description: "The demand's product." })
  product: string;

  @ApiProperty({ example: "kg", description: "The demand's unit." })
  unit: string;

  @ApiProperty({ enum: CONSUMPTION_PERIODS, enumName: "ConsumptionPeriod", description: "The demand's period." })
  demandPeriod: ConsumptionPeriodName;

  @ApiProperty({ format: "date", example: "2026-11-23" })
  demandPeriodStart: string;

  @ApiProperty({ format: "date", example: "2026-11-29" })
  demandPeriodEnd: string;

  @ApiProperty({ example: "Lanka Agro Suppliers" })
  supplierName: string;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "Your supplier entry, when chosen from your list." })
  supplierId: string | null;

  @ApiProperty({ format: "date", example: "2026-11-29" })
  date: string;

  @ApiProperty({ example: 40 })
  quantity: number;

  @ApiProperty({ nullable: true, type: Number, example: 150 })
  unitPrice: number | null;

  @ApiProperty({ nullable: true, type: String })
  notes: string | null;

  @ApiProperty({ enum: SUPPLY_STATUSES, enumName: "SupplyStatus" })
  status: SupplyStatusName;

  @ApiProperty({
    format: "uuid",
    nullable: true,
    type: String,
    description: "The daily consumption record created when this supply was marked SUPPLIED.",
  })
  consumptionRecordId: string | null;

  @ApiProperty({
    format: "uuid",
    nullable: true,
    type: String,
    description: "The seller's supply request this came from, when it was accepted from the feed.",
  })
  requestId: string | null;

  @ApiProperty({ format: "date-time" })
  createdAt: string;
}
