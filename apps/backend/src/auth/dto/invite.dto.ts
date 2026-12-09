import { ApiProperty, ApiPropertyOptional, ApiSchema, OmitType } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsEmail, IsIn, IsOptional, IsString, MaxLength } from "class-validator";
import { CLIENT_TYPES, type ClientType, RegisterDto, ROLES, type RoleName } from "./auth.dto.js";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);
const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim().toLowerCase() : value;
/** Blank names count as "not given". */
const blankToUndefined = ({ value }: { value: unknown }) => {
  const v = typeof value === "string" ? value.trim() : value;
  return v === "" ? undefined : v;
};

@ApiSchema({ name: "CreateAccountInviteRequest", description: "Who to invite and with which role. Names pre-fill the sign-up form." })
export class CreateInviteDto {
  @ApiProperty({ example: "jane@example.com" })
  @Transform(normalizeEmail)
  @MaxLength(254)
  @IsEmail({}, { message: "Enter a valid email address." })
  email: string;

  @ApiPropertyOptional({ example: "Jane" })
  @Transform(blankToUndefined)
  @IsOptional()
  @MaxLength(100)
  @IsString()
  firstName?: string;

  @ApiPropertyOptional({ example: "Farmer" })
  @Transform(blankToUndefined)
  @IsOptional()
  @MaxLength(100)
  @IsString()
  lastName?: string;

  @ApiProperty({ enum: ROLES, enumName: "Role", example: "SELLER", description: "The role the new account gets." })
  @IsIn(ROLES, { message: "Choose a role: Admin, Buyer, Seller or Supplier." })
  role: RoleName;
}

@ApiSchema({ name: "AccountInvite", description: "A pending invitation to create an account." })
export class InviteDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ example: "jane@example.com" })
  email: string;

  @ApiProperty({ type: String, nullable: true, example: "Jane" })
  firstName: string | null;

  @ApiProperty({ type: String, nullable: true, example: "Farmer" })
  lastName: string | null;

  @ApiProperty({ enum: ROLES, enumName: "Role", example: "SELLER" })
  role: RoleName;

  @ApiProperty({ type: String, nullable: true, description: "Full name of the admin who sent it; null if that account is gone." })
  invitedBy: string | null;

  @ApiProperty({ format: "date-time", description: "After this the link no longer works." })
  expiresAt: string;

  @ApiProperty({ format: "date-time" })
  createdAt: string;
}

@ApiSchema({ name: "CreatedAccountInvite", description: "A new (or renewed) invite and its one-time token." })
export class CreatedInviteDto {
  @ApiProperty({ type: InviteDto })
  invite: InviteDto;

  @ApiProperty({
    description:
      "The secret for the sign-up link (portal: /invite/<token>). Only returned now: it's stored hashed and can't be shown again.",
  })
  token: string;
}

@ApiSchema({ name: "AccountInvitePreview", description: "What an invite link signs you up as. Shown on the sign-up page." })
export class InvitePreviewDto {
  @ApiProperty({ example: "jane@example.com", description: "The account's email; it can't be changed on sign-up." })
  email: string;

  @ApiProperty({ type: String, nullable: true, example: "Jane" })
  firstName: string | null;

  @ApiProperty({ type: String, nullable: true, example: "Farmer" })
  lastName: string | null;

  @ApiProperty({ enum: ROLES, enumName: "Role", example: "SELLER" })
  role: RoleName;

  @ApiProperty({ format: "date-time" })
  expiresAt: string;
}

// Same name and password rules as registration; email and role come from the invite.
@ApiSchema({ name: "AcceptAccountInviteRequest" })
export class AcceptInviteDto extends OmitType(RegisterDto, ["email", "accountType", "inviteToken", "client"] as const) {
  @ApiPropertyOptional({
    enum: CLIENT_TYPES,
    enumName: "ClientType",
    description: "Send `MOBILE` from the mobile app to get `token` in the response instead of a cookie. Leave it out for the portal.",
  })
  @IsOptional()
  @IsIn(CLIENT_TYPES)
  client?: ClientType;
}
