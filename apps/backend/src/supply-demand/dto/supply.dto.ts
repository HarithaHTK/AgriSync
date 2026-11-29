import { ApiProperty, ApiPropertyOptional, ApiSchema, OmitType, PartialType } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import {
  IsDateString,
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

  @ApiProperty({ example: "Lanka Agro Suppliers", maxLength: 100 })
  @MaxLength(100, { message: "Supplier name can be at most 100 characters." })
  @IsNotEmpty({ message: "Enter the supplier's name." })
  @IsString({ message: "Enter the supplier's name." })
  @Transform(trim)
  supplierName: string;

  @ApiProperty({ example: "2026-11-29", description: "Day it was supplied (YYYY-MM-DD). Future days are rejected." })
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

@ApiSchema({ name: "ListSuppliesQuery" })
export class ListSuppliesQueryDto {
  @ApiPropertyOptional({ format: "uuid", description: "Only this demand's supplies." })
  @IsOptional()
  @IsUUID("all", { message: "demandId must be a UUID." })
  demandId?: string;
}

@ApiSchema({ name: "Supply", description: "A delivery from a supplier against one of your demands." })
export class SupplyDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ format: "uuid" })
  demandId: string;

  @ApiProperty({ format: "uuid", nullable: true, type: String })
  portionId: string | null;

  @ApiProperty({ nullable: true, type: String, format: "date", description: "Due day of the linked portion." })
  portionDueDate: string | null;

  @ApiProperty({ example: "Urea fertilizer", description: "The demand's product." })
  product: string;

  @ApiProperty({ example: "kg", description: "The demand's unit." })
  unit: string;

  @ApiProperty({ example: "Lanka Agro Suppliers" })
  supplierName: string;

  @ApiProperty({ format: "date", example: "2026-11-29" })
  date: string;

  @ApiProperty({ example: 40 })
  quantity: number;

  @ApiProperty({ nullable: true, type: Number, example: 150 })
  unitPrice: number | null;

  @ApiProperty({ nullable: true, type: String })
  notes: string | null;

  @ApiProperty({ format: "date-time" })
  createdAt: string;
}
