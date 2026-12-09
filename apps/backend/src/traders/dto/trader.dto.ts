import { ApiProperty, ApiPropertyOptional, ApiSchema, PartialType } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsEmail, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateIf } from "class-validator";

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

  @ApiProperty({
    example: "greenfarm@example.com",
    maxLength: 254,
    description:
      "Required. If it's the email of an AgriSync user or of a trader someone else added, you get 409: add that one " +
      "with POST /api/traders/link instead (look it up with GET /api/traders/lookup).",
  })
  @MaxLength(254, { message: "Email can be at most 254 characters." })
  @IsEmail({}, { message: "Enter a valid email address." })
  @IsNotEmpty({ message: "Enter the trader's email." })
  @Transform(({ value }) => (typeof value === "string" ? value.trim().toLowerCase() : value))
  email: string;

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
    "Someone you trade with. AgriSync users you bought stock from or sold to are added automatically. Add others from " +
    "search (AgriSync users and placeholders), as a new placeholder by email, or by CSV.",
})
export class TraderDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ example: "Green Farm" }) name: string;
  @ApiProperty({ type: String, nullable: true }) phone: string | null;
  @ApiProperty({ type: String, nullable: true }) email: string | null;
  @ApiProperty({ type: String, nullable: true }) location: string | null;
  @ApiProperty({ type: String, nullable: true }) notes: string | null;
  @ApiProperty({ format: "uuid", type: String, nullable: true, description: "The AgriSync user, when it is one." }) userId: string | null;
  @ApiProperty({
    format: "uuid",
    type: String,
    nullable: true,
    description: "Set while they aren't on AgriSync yet: the shared placeholder for their email. Cleared (and userId set) when they sign up.",
  })
  placeholderId: string | null;
  @ApiProperty({ enum: ["BUYER", "SELLER", "SUPPLIER", "ADMIN"], nullable: true, description: "The AgriSync user's account type." })
  role: "BUYER" | "SELLER" | "SUPPLIER" | "ADMIN" | null;
  @ApiProperty({ enum: TRADER_RELATIONS, description: "SUPPLIER: you bought from them. BUYER: you sold to them. BOTH, or NONE yet." })
  relation: TraderRelationName;
  @ApiProperty({ type: TraderDealsDto, description: "Stock you bought from them." }) bought: TraderDealsDto;
  @ApiProperty({ type: TraderDealsDto, description: "Stock you sold to them." }) sold: TraderDealsDto;
  @ApiProperty({ format: "date", type: String, nullable: true }) lastDealOn: string | null;
  @ApiProperty({ format: "date-time" }) createdAt: string;
}

export const TRADER_MATCH_KINDS = ["USER", "PLACEHOLDER"] as const;

@ApiSchema({ name: "LinkTraderRequest", description: "Add an AgriSync user or an existing placeholder to your traders. Send exactly one." })
export class LinkTraderDto {
  @ApiPropertyOptional({ format: "uuid", description: "An AgriSync user (from search or lookup)." })
  @IsOptional()
  @IsUUID("all", { message: "Choose someone from the search." })
  userId?: string;

  @ApiPropertyOptional({ format: "uuid", description: "A placeholder trader (from search or lookup)." })
  @IsOptional()
  @IsUUID("all", { message: "Choose someone from the search." })
  placeholderId?: string;
}

export class SearchTradersQuery {
  @ApiProperty({ description: "Part of a name or email, at least 2 characters.", minLength: 2, maxLength: 100 })
  @MaxLength(100, { message: "Search can be at most 100 characters." })
  @MinLength(2, { message: "Type at least 2 characters." })
  @IsString({ message: "Type at least 2 characters." })
  @Transform(trim)
  q: string;
}

export class LookupTraderQuery {
  @ApiProperty({ example: "greenfarm@example.com" })
  @IsEmail({}, { message: "Enter a valid email address." })
  @Transform(({ value }) => (typeof value === "string" ? value.trim().toLowerCase() : value))
  email: string;
}

@ApiSchema({ name: "TraderMatch", description: "Someone you can add to your traders: an AgriSync user, or a placeholder someone added." })
export class TraderMatchDto {
  @ApiProperty({ enum: TRADER_MATCH_KINDS, description: "USER: on AgriSync. PLACEHOLDER: added by someone, not on AgriSync yet." })
  kind: (typeof TRADER_MATCH_KINDS)[number];
  @ApiProperty({ format: "uuid", description: "The user id (USER) or placeholder id (PLACEHOLDER): send it to POST /api/traders/link." })
  id: string;
  @ApiProperty({ example: "Green Farm" }) name: string;
  @ApiProperty({ example: "greenfarm@example.com" }) email: string;
  @ApiProperty({ enum: ["BUYER", "SELLER", "SUPPLIER"], nullable: true, description: "The account type (USER only)." })
  role: "BUYER" | "SELLER" | "SUPPLIER" | null;
  @ApiProperty({ type: String, nullable: true }) location: string | null;
  @ApiProperty({ format: "uuid", type: String, nullable: true, description: "Your trader for them, when they're already in your list." })
  traderId: string | null;
}

@ApiSchema({ name: "TraderLookup", description: "Who already has an email." })
export class TraderLookupDto {
  @ApiProperty({ type: TraderMatchDto, nullable: true, description: "Null when nobody on AgriSync or among placeholders has it." })
  match: TraderMatchDto | null;
}

@ApiSchema({ name: "SellerRequestStats", description: "A seller's supply requests to you." })
export class SellerRequestStatsDto {
  @ApiProperty() total: number;
  @ApiProperty() pending: number;
  @ApiProperty() accepted: number;
  @ApiProperty() rejected: number;
  @ApiProperty({ description: "Accepted requests the seller has delivered." }) delivered: number;
}

@ApiSchema({ name: "SellerDetails", description: "Basic details of a seller who has sent you supply requests." })
export class SellerDetailsDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ example: "Sunil" }) firstName: string;
  @ApiProperty({ example: "Perera" }) lastName: string;
  @ApiProperty({ example: "sunil@example.com" }) email: string;
  @ApiProperty({ format: "date-time" }) memberSince: string;
  @ApiProperty({ type: SellerRequestStatsDto }) requests: SellerRequestStatsDto;
  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "Your trader for them, if they're in your list." })
  traderId: string | null;
}
