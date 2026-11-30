import { ApiProperty, ApiPropertyOptional, ApiSchema, OmitType, PartialType } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsBoolean, IsEmail, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);
/** Empty strings clear optional text fields. */
const trimOrNull = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() || null : value);

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({ name: "CreateSupplierRequest", description: "Someone you get supplies from." })
export class CreateSupplierDto {
  @ApiProperty({ example: "Sunil Perera", maxLength: 100 })
  @MaxLength(100, { message: "Name can be at most 100 characters." })
  @IsNotEmpty({ message: "Enter the supplier's name." })
  @IsString({ message: "Enter the supplier's name." })
  @Transform(trim)
  name: string;

  @ApiPropertyOptional({ example: "0771234567", maxLength: 30, nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(30, { message: "Phone can be at most 30 characters." })
  @IsString({ message: "Phone must be text." })
  @Transform(trimOrNull)
  phone?: string | null;

  @ApiPropertyOptional({ example: "sunil@example.com", maxLength: 254, nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(254, { message: "Email can be at most 254 characters." })
  @IsEmail({}, { message: "Enter a valid email address." })
  @Transform(({ value }) => (typeof value === "string" ? value.trim().toLowerCase() || null : value))
  email?: string | null;

  @ApiPropertyOptional({ example: "Nuwara Eliya", maxLength: 100, nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(100, { message: "Location can be at most 100 characters." })
  @IsString({ message: "Location must be text." })
  @Transform(trimOrNull)
  location?: string | null;

  @ApiPropertyOptional({ example: "Carrots, leeks, cabbage", maxLength: 200, nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(200, { message: "Products can be at most 200 characters." })
  @IsString({ message: "Products must be text." })
  @Transform(trimOrNull)
  products?: string | null;

  @ApiPropertyOptional({ maxLength: 500, nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(500, { message: "Notes can be at most 500 characters." })
  @IsString({ message: "Notes must be text." })
  @Transform(trimOrNull)
  notes?: string | null;

  @ApiPropertyOptional({ default: false, description: "Also create an invite link for them to join AgriSync as a seller." })
  @IsOptional()
  @IsBoolean({ message: "invite must be true or false." })
  invite?: boolean;
}

@ApiSchema({ name: "UpdateSupplierRequest", description: "Fields to change; omitted fields stay as they are." })
export class UpdateSupplierDto extends PartialType(OmitType(CreateSupplierDto, ["invite"] as const)) {}

@ApiSchema({ name: "AddSellerAsSupplierRequest" })
export class AddSellerAsSupplierDto {
  @ApiProperty({ format: "uuid", description: "A seller who has sent you a supply request (see SupplyRequest.sellerId)." })
  @IsUUID("all", { message: "Choose a seller." })
  sellerId: string;
}

@ApiSchema({ name: "SupplierSeller", description: "The AgriSync seller a supplier is linked to." })
export class SupplierSellerDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ example: "Sunil" })
  firstName: string;

  @ApiProperty({ example: "Perera" })
  lastName: string;
}

@ApiSchema({ name: "Supplier" })
export class SupplierDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ example: "Sunil Perera" })
  name: string;

  @ApiProperty({ nullable: true, type: String })
  phone: string | null;

  @ApiProperty({ nullable: true, type: String })
  email: string | null;

  @ApiProperty({ nullable: true, type: String })
  location: string | null;

  @ApiProperty({ nullable: true, type: String })
  products: string | null;

  @ApiProperty({ nullable: true, type: String })
  notes: string | null;

  @ApiProperty({ type: SupplierSellerDto, nullable: true, description: "Set once they're on AgriSync as a seller." })
  seller: SupplierSellerDto | null;

  @ApiProperty({ description: "An invite link is out and hasn't been used yet." })
  invited: boolean;

  @ApiProperty({ format: "date-time", nullable: true, type: String })
  invitedAt: string | null;

  @ApiProperty({ description: "Supplies you've recorded from them." })
  supplyCount: number;

  @ApiProperty({ format: "date", nullable: true, type: String, description: "Day of their latest supply." })
  lastSupplyDate: string | null;

  @ApiProperty({ format: "date-time" })
  createdAt: string;
}

@ApiSchema({ name: "SupplierInvite", description: "A link the supplier opens to sign up as a seller, linked to you." })
export class SupplierInviteDto {
  @ApiProperty()
  token: string;

  @ApiProperty({ example: "http://localhost:3000/register?invite=…" })
  url: string;

  @ApiProperty({ type: SupplierDto })
  supplier: SupplierDto;
}

@ApiSchema({ name: "SupplierInvitePreview", description: "What the sign-up page shows for an invite link." })
export class InvitePreviewDto {
  @ApiProperty({ example: "Nimal Silva", description: "The buyer who sent the invite." })
  buyerName: string;

  @ApiProperty({ example: "Sunil Perera", description: "The name the buyer saved for the supplier." })
  name: string;

  @ApiProperty({ nullable: true, type: String })
  email: string | null;
}

@ApiSchema({ name: "SellerRequestStats", description: "A seller's supply requests to you." })
export class SellerRequestStatsDto {
  @ApiProperty()
  total: number;

  @ApiProperty()
  pending: number;

  @ApiProperty()
  accepted: number;

  @ApiProperty()
  rejected: number;

  @ApiProperty({ description: "Accepted requests the seller has delivered." })
  delivered: number;
}

@ApiSchema({ name: "SellerDetails", description: "Basic details of a seller who has sent you supply requests." })
export class SellerDetailsDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ example: "Sunil" })
  firstName: string;

  @ApiProperty({ example: "Perera" })
  lastName: string;

  @ApiProperty({ example: "sunil@example.com" })
  email: string;

  @ApiProperty({ format: "date-time" })
  memberSince: string;

  @ApiProperty({ type: SellerRequestStatsDto })
  requests: SellerRequestStatsDto;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "Your supplier entry for them, if they're in your list." })
  supplierId: string | null;
}
