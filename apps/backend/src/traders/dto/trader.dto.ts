import { ApiProperty, ApiPropertyOptional, ApiSchema, OmitType, PartialType } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsBoolean, IsEmail, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);
/** Empty strings clear optional text fields. */
const trimOrNull = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() || null : value);

export const TRADER_TABS = ["BUYER", "SELLER", "SUPPLIER", "NOT_ON_AGRISYNC"] as const;
export type TraderTab = (typeof TRADER_TABS)[number];

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({ name: "CreateTraderRequest", description: "Someone you buy from or sell to. Their email links them to AgriSync." })
export class CreateTraderDto {
  @ApiProperty({ example: "Sunil Perera", maxLength: 100 })
  @MaxLength(100, { message: "Name can be at most 100 characters." })
  @IsNotEmpty({ message: "Enter the trader's name." })
  @IsString({ message: "Enter the trader's name." })
  @Transform(trim)
  name: string;

  @ApiProperty({
    example: "sunil@example.com",
    maxLength: 254,
    description: "Required. Links them to their AgriSync account, now or when they join.",
  })
  @MaxLength(254, { message: "Email can be at most 254 characters." })
  @IsEmail({}, { message: "Enter a valid email address." })
  @IsNotEmpty({ message: "Enter the trader's email." })
  @IsString({ message: "Enter the trader's email." })
  @Transform(({ value }) => (typeof value === "string" ? value.trim().toLowerCase() : value))
  email: string;

  @ApiPropertyOptional({ example: "0771234567", maxLength: 30, nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(30, { message: "Phone can be at most 30 characters." })
  @IsString({ message: "Phone must be text." })
  @Transform(trimOrNull)
  phone?: string | null;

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

  @ApiPropertyOptional({ default: false, description: "Also create an invite link (only for traders not on AgriSync)." })
  @IsOptional()
  @IsBoolean({ message: "invite must be true or false." })
  invite?: boolean;
}

@ApiSchema({ name: "UpdateTraderRequest", description: "Fields to change; omitted fields stay as they are." })
export class UpdateTraderDto extends PartialType(OmitType(CreateTraderDto, ["invite"] as const)) {}

@ApiSchema({ name: "AddUserAsTraderRequest" })
export class AddUserAsTraderDto {
  @ApiProperty({ format: "uuid", description: "An AgriSync user you've dealt with." })
  @IsUUID("all", { message: "Choose a trader." })
  userId: string;
}

@ApiSchema({
  name: "Trader",
  description:
    "A row in your Traders list: an entry you saved (contactId), an AgriSync user you've dealt with (userId), or both.",
})
export class TraderDto {
  @ApiProperty({ description: "Stable row key: the entry id, or `user:<userId>` for a trader you haven't saved." })
  id: string;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "Your saved entry, if any." })
  contactId: string | null;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "The AgriSync user (registered or not yet)." })
  userId: string | null;

  @ApiProperty({ enum: TRADER_TABS, enumName: "TraderTab" })
  tab: TraderTab;

  @ApiProperty({ example: "Sunil Perera" })
  name: string;

  @ApiProperty({ nullable: true, type: String })
  email: string | null;

  @ApiProperty({ nullable: true, type: String })
  phone: string | null;

  @ApiProperty({ nullable: true, type: String })
  location: string | null;

  @ApiProperty({ nullable: true, type: String })
  products: string | null;

  @ApiProperty({ nullable: true, type: String })
  notes: string | null;

  @ApiProperty({ description: "An invite link is out and hasn't been used yet." })
  invited: boolean;

  @ApiProperty({ format: "date-time", nullable: true, type: String })
  invitedAt: string | null;

  @ApiProperty({ description: "Requests, orders and order pieces between you (including uploaded history)." })
  deals: number;

  @ApiProperty({ format: "date", nullable: true, type: String, description: "Day of the latest of those." })
  lastDealDate: string | null;

  @ApiProperty({ description: "Supplies you've recorded from them (buyers)." })
  supplyCount: number;

  @ApiProperty({ format: "date", nullable: true, type: String })
  lastSupplyDate: string | null;

  @ApiProperty({ format: "date-time", nullable: true, type: String, description: "When they joined AgriSync." })
  memberSince: string | null;
}

@ApiSchema({ name: "TraderInvite", description: "A link the trader opens to create their AgriSync account, linked to you." })
export class TraderInviteDto {
  @ApiProperty()
  token: string;

  @ApiProperty({ example: "http://localhost:3000/register?invite=…" })
  url: string;

  @ApiProperty({ type: TraderDto })
  trader: TraderDto;
}

@ApiSchema({ name: "TraderInvitePreview", description: "What the sign-up page shows for an invite link." })
export class InvitePreviewDto {
  @ApiProperty({ example: "Nimal Silva", description: "Who sent the invite." })
  inviterName: string;

  @ApiProperty({ example: "Sunil Perera", description: "The name they saved for you." })
  name: string;

  @ApiProperty({ nullable: true, type: String })
  email: string | null;
}

@ApiSchema({ name: "TraderDealStats", description: "Requests between you and an AgriSync trader." })
export class TraderDealStatsDto {
  @ApiProperty()
  total: number;

  @ApiProperty()
  pending: number;

  @ApiProperty()
  accepted: number;

  @ApiProperty()
  rejected: number;

  @ApiProperty({ description: "Orders delivered between you." })
  delivered: number;
}

@ApiSchema({ name: "TraderDetails", description: "Basic details of an AgriSync user you've dealt with." })
export class TraderDetailsDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty()
  firstName: string;

  @ApiProperty()
  lastName: string;

  @ApiProperty()
  email: string;

  @ApiProperty({ enum: ["BUYER", "SELLER", "SUPPLIER"], nullable: true, type: String, description: "Null: not on AgriSync yet." })
  role: "BUYER" | "SELLER" | "SUPPLIER" | null;

  @ApiProperty({ format: "date-time", nullable: true, type: String })
  memberSince: string | null;

  @ApiProperty({ type: TraderDealStatsDto })
  requests: TraderDealStatsDto;

  @ApiProperty({ format: "uuid", nullable: true, type: String, description: "Your saved entry for them, if any." })
  contactId: string | null;
}
