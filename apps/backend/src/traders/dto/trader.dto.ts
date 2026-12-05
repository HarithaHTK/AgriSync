import { ApiProperty, ApiPropertyOptional, ApiSchema, PartialType } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsEmail, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateIf } from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);
/** Empty strings clear optional text fields. */
const trimOrNull = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() || null : value);

export const TRADER_RELATIONS = ["SUPPLIER", "BUYER", "BOTH", "NONE"] as const;
export type TraderRelationName = (typeof TRADER_RELATIONS)[number];

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({ name: "CreateTraderRequest", description: "Someone you buy stock from or sell stock to." })
export class CreateTraderDto {
  @ApiProperty({ example: "Green Farm", maxLength: 100 })
  @MaxLength(100, { message: "Name can be at most 100 characters." })
  @IsNotEmpty({ message: "Enter the trader's name." })
  @IsString({ message: "Enter the trader's name." })
  @Transform(trim)
  name: string;

  @ApiPropertyOptional({ example: "0771234567", maxLength: 30, nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(30, { message: "Phone can be at most 30 characters." })
  @IsString({ message: "Phone must be text." })
  @Transform(trimOrNull)
  phone?: string | null;

  @ApiPropertyOptional({ example: "greenfarm@example.com", maxLength: 254, nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(254, { message: "Email can be at most 254 characters." })
  @IsEmail({}, { message: "Enter a valid email address." })
  @Transform(({ value }) => (typeof value === "string" ? value.trim().toLowerCase() || null : value))
  email?: string | null;

  @ApiPropertyOptional({ example: "Dambulla", maxLength: 100, nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(100, { message: "Location can be at most 100 characters." })
  @IsString({ message: "Location must be text." })
  @Transform(trimOrNull)
  location?: string | null;

  @ApiPropertyOptional({ maxLength: 500, nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(500, { message: "Notes can be at most 500 characters." })
  @IsString({ message: "Notes must be text." })
  @Transform(trimOrNull)
  notes?: string | null;
}

@ApiSchema({ name: "UpdateTraderRequest", description: "Fields to change; omitted fields stay as they are." })
export class UpdateTraderDto extends PartialType(CreateTraderDto) {}

@ApiSchema({ name: "TraderDeals", description: "Deals one way with a trader." })
export class TraderDealsDto {
  @ApiProperty({ example: 3 }) deals: number;
  @ApiProperty({ example: 42000, description: "LKR: quantity × unit price, over deals with a known price." }) amount: number;
  @ApiProperty({ description: "Some deals have no price, so amount is incomplete." }) amountIncomplete: boolean;
}

@ApiSchema({
  name: "Trader",
  description:
    "Someone you trade with. AgriSync users you bought stock from or sold to are added automatically; add others by " +
    "hand or by CSV.",
})
export class TraderDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ example: "Green Farm" }) name: string;
  @ApiProperty({ type: String, nullable: true }) phone: string | null;
  @ApiProperty({ type: String, nullable: true }) email: string | null;
  @ApiProperty({ type: String, nullable: true }) location: string | null;
  @ApiProperty({ type: String, nullable: true }) notes: string | null;
  @ApiProperty({ format: "uuid", type: String, nullable: true, description: "The AgriSync user, when it is one." }) userId: string | null;
  @ApiProperty({ enum: ["BUYER", "SELLER", "SUPPLIER", "ADMIN"], nullable: true, description: "The AgriSync user's account type." })
  role: "BUYER" | "SELLER" | "SUPPLIER" | "ADMIN" | null;
  @ApiProperty({ enum: TRADER_RELATIONS, description: "SUPPLIER: you bought from them. BUYER: you sold to them. BOTH, or NONE yet." })
  relation: TraderRelationName;
  @ApiProperty({ type: TraderDealsDto, description: "Stock you bought from them." }) bought: TraderDealsDto;
  @ApiProperty({ type: TraderDealsDto, description: "Stock you sold to them." }) sold: TraderDealsDto;
  @ApiProperty({ format: "date", type: String, nullable: true }) lastDealOn: string | null;
  @ApiProperty({ format: "date-time" }) createdAt: string;
}
