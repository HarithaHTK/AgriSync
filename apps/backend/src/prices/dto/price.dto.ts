import { ApiProperty, ApiPropertyOptional, ApiSchema, OmitType, PartialType } from "@nestjs/swagger";
import { IsDateString, IsIn, IsNumber, IsOptional, IsUUID, Matches, Max, Min } from "class-validator";
import { CONSUMPTION_UNITS } from "../../consumption/dto/consumption.dto.js";

export const PRICE_SOURCES = ["CONSUMPTION", "MANUAL"] as const;
export type PriceSourceName = (typeof PRICE_SOURCES)[number];

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({ name: "CreateProductPriceRequest" })
export class CreatePriceDto {
  @ApiProperty({ format: "uuid", description: "One of your products (see /api/products)." })
  @IsUUID("all", { message: "Choose one of your products." })
  productId: string;

  @ApiProperty({ example: "2026-11-29", description: "The day this price applies to (YYYY-MM-DD). Future days are rejected." })
  @IsDateString({ strict: true }, { message: "Choose a valid date." })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Choose a valid date." })
  date: string;

  @ApiProperty({ enum: CONSUMPTION_UNITS, example: "kg", description: "The unit the price is per." })
  @IsIn(CONSUMPTION_UNITS, { message: `Unit must be one of: ${CONSUMPTION_UNITS.join(", ")}.` })
  unit: string;

  @ApiProperty({ example: 250, description: "Price per unit in LKR (up to 2 decimals)." })
  @Max(9_999_999_999, { message: "Unit price is too large." })
  @Min(0, { message: "Unit price can't be negative." })
  @IsNumber({ maxDecimalPlaces: 2 }, { message: "Enter the unit price (up to 2 decimals)." })
  unitPrice: number;
}

@ApiSchema({
  name: "UpdateProductPriceRequest",
  description: "Fields to change; omitted fields are left as they are. The product can't change. Any edit marks the price MANUAL.",
})
export class UpdatePriceDto extends PartialType(OmitType(CreatePriceDto, ["productId"] as const)) {}

@ApiSchema({ name: "ListProductPricesQuery" })
export class ListPricesQueryDto {
  @ApiPropertyOptional({ format: "uuid", description: "Only this product's prices." })
  @IsOptional()
  @IsUUID("all", { message: "productId must be a UUID." })
  productId?: string;

  @ApiPropertyOptional({ example: "2026-11-01", description: "First day to include (YYYY-MM-DD)." })
  @IsOptional()
  @IsDateString({ strict: true }, { message: "from must be a date (YYYY-MM-DD)." })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "from must be a date (YYYY-MM-DD)." })
  from?: string;

  @ApiPropertyOptional({ example: "2026-11-30", description: "Last day to include (YYYY-MM-DD)." })
  @IsOptional()
  @IsDateString({ strict: true }, { message: "to must be a date (YYYY-MM-DD)." })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "to must be a date (YYYY-MM-DD)." })
  to?: string;
}

@ApiSchema({
  name: "ProductPrice",
  description:
    "A product's unit price on one day. CONSUMPTION prices follow that day's daily consumption " +
    "(total spent ÷ total quantity); MANUAL prices were added or edited by you and are kept as they are.",
})
export class PriceDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ format: "uuid" })
  productId: string;

  @ApiProperty({ example: "Urea fertilizer" })
  product: string;

  @ApiProperty({ nullable: true, type: String, example: "Fertilizer", description: "The product's current category." })
  category: string | null;

  @ApiProperty({ format: "date", example: "2026-11-29" })
  date: string;

  @ApiProperty({ example: "kg" })
  unit: string;

  @ApiProperty({ example: 250, description: "LKR per unit." })
  unitPrice: number;

  @ApiProperty({ enum: PRICE_SOURCES, enumName: "PriceSource" })
  source: PriceSourceName;

  @ApiProperty({ format: "date-time" })
  updatedAt: string;
}
