import { ApiProperty, ApiPropertyOptional, ApiSchema, PartialType } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateIf } from "class-validator";
import { CONSUMPTION_UNITS } from "../../consumption/dto/consumption.dto.js";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);
/** Blank strings become null (clears the optional field). */
const blankToNull = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim() || null : value;

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({ name: "CreateProductCategoryRequest" })
export class CreateCategoryDto {
  @ApiProperty({ example: "Fertilizer", maxLength: 60 })
  @Transform(trim)
  @MaxLength(60, { message: "Category name must be at most 60 characters." })
  @MinLength(1, { message: "Enter a category name." })
  @IsString({ message: "Enter a category name." })
  name: string;
}

@ApiSchema({ name: "UpdateProductCategoryRequest" })
export class UpdateCategoryDto extends CreateCategoryDto {}

@ApiSchema({ name: "CreateProductRequest" })
export class CreateProductDto {
  @ApiProperty({ example: "Urea fertilizer", maxLength: 100 })
  @Transform(trim)
  @MaxLength(100, { message: "Product name must be at most 100 characters." })
  @MinLength(1, { message: "Enter a product name." })
  @IsString({ message: "Enter a product name." })
  name: string;

  @ApiPropertyOptional({ format: "uuid", nullable: true, type: String, description: "One of your categories; null for none." })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID("all", { message: "Choose one of your categories." })
  categoryId?: string | null;

  @ApiProperty({ enum: CONSUMPTION_UNITS, example: "kg", description: "Default unit when recording consumption." })
  @IsIn(CONSUMPTION_UNITS, { message: `Unit must be one of: ${CONSUMPTION_UNITS.join(", ")}.` })
  unit: string;

  @ApiPropertyOptional({ nullable: true, type: String, maxLength: 500 })
  @IsOptional()
  @Transform(blankToNull)
  @ValidateIf((_, v) => v !== null)
  @MaxLength(500, { message: "Description must be at most 500 characters." })
  @IsString()
  description?: string | null;
}

@ApiSchema({ name: "UpdateProductRequest", description: "Fields to change; omitted fields are left as they are." })
export class UpdateProductDto extends PartialType(CreateProductDto) {}

@ApiSchema({ name: "ProductCategory" })
export class CategoryDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ example: "Fertilizer" })
  name: string;

  @ApiProperty({ example: 3, description: "How many of your products are in this category." })
  productCount: number;

  @ApiProperty({ format: "date-time" })
  createdAt: string;
}

@ApiSchema({ name: "ProductCategoryRef" })
export class CategoryRefDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ example: "Fertilizer" })
  name: string;
}

@ApiSchema({ name: "Product" })
export class ProductDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ example: "Urea fertilizer" })
  name: string;

  @ApiProperty({ enum: CONSUMPTION_UNITS, example: "kg" })
  unit: string;

  @ApiProperty({ nullable: true, type: String })
  description: string | null;

  @ApiProperty({ type: CategoryRefDto, nullable: true })
  category: CategoryRefDto | null;

  @ApiProperty({ format: "date-time" })
  createdAt: string;
}
