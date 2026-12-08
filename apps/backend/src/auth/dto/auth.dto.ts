import { ApiProperty, ApiPropertyOptional, ApiSchema } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
  ValidateIf,
} from "class-validator";

/** Kinds of client that can sign in. Omitted means the portal, which keeps its session in a cookie. */
export const CLIENT_TYPES = ["MOBILE"] as const;
export type ClientType = (typeof CLIENT_TYPES)[number];

export const ROLES = ["ADMIN", "BUYER", "SELLER", "SUPPLIER"] as const;
/** Languages the AI answers in: English, Sinhala, Tamil. */
export const AI_LANGUAGES = ["EN", "SI", "TA"] as const;
export type AiLanguageName = (typeof AI_LANGUAGES)[number];
export type RoleName = (typeof ROLES)[number];

/** Account types offered on the registration form. */
export const ACCOUNT_TYPES = ["BUYER", "SELLER", "SUPPLIER"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];
/** Account types that can currently register. */
export const OPEN_ACCOUNT_TYPES: readonly AccountType[] = ["BUYER", "SELLER", "SUPPLIER"];

/** The decorated field must equal another field of the same object (e.g. confirmPassword === password). */
function Matches(property: string, options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: "matches",
      target: object.constructor,
      propertyName,
      constraints: [property],
      options,
      validator: {
        validate: (value: unknown, args: ValidationArguments) =>
          value === (args.object as Record<string, unknown>)[args.constraints[0] as string],
      },
    });
}

const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim().toLowerCase() : value;
const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

@ApiSchema({ name: "LoginRequest" })
export class LoginDto {
  @ApiProperty({ example: "admin@agrisync.com" })
  @Transform(normalizeEmail)
  @IsEmail({}, { message: "Enter a valid email address." })
  email: string;

  @ApiProperty({ example: "Password@123" })
  @MaxLength(200)
  @MinLength(1, { message: "Enter your password." })
  @IsString({ message: "Enter your password." })
  password: string;

  @ApiPropertyOptional({
    enum: CLIENT_TYPES,
    enumName: "ClientType",
    description:
      "Send `MOBILE` from the mobile app. The response then carries `token` and `expiresAt` and no cookie is set. " +
      "Send the token as `Authorization: Bearer <token>`. Leave it out for the portal.",
  })
  @IsOptional()
  @IsIn(CLIENT_TYPES)
  client?: ClientType;
}

// Validators run bottom-up and stop at the first failure (stopAtFirstError), so the most basic
// check ("is it there?") goes last and its message is what a user sees for an empty field.
@ApiSchema({ name: "RegisterRequest" })
export class RegisterDto {
  @ApiProperty({ example: "Jane" })
  @Transform(trim)
  @MaxLength(100)
  @MinLength(1, { message: "Enter your first name." })
  @IsString({ message: "Enter your first name." })
  firstName: string;

  @ApiProperty({ example: "Farmer" })
  @Transform(trim)
  @MaxLength(100)
  @MinLength(1, { message: "Enter your last name." })
  @IsString({ message: "Enter your last name." })
  lastName: string;

  @ApiProperty({ example: "jane@example.com" })
  @Transform(normalizeEmail)
  @MaxLength(254)
  @IsEmail({}, { message: "Enter a valid email address." })
  email: string;

  @ApiProperty({ minLength: 8, example: "a-strong-password" })
  @MaxLength(200)
  @MinLength(8, { message: "Password must be at least 8 characters." })
  @IsString({ message: "Enter a password." })
  password: string;

  @ApiProperty({ example: "a-strong-password", description: "Must equal `password`." })
  @Matches("password", { message: "Passwords do not match." })
  @IsString({ message: "Confirm your password." })
  confirmPassword: string;

  @ApiProperty({
    enum: ACCOUNT_TYPES,
    enumName: "AccountType",
    example: "BUYER",
    description: "Buyer, seller or supplier (someone who grows or produces goods).",
  })
  @IsIn(OPEN_ACCOUNT_TYPES, {
    message: ({ value }) =>
      (ACCOUNT_TYPES as readonly unknown[]).includes(value)
        ? `${String(value).charAt(0)}${String(value).slice(1).toLowerCase()} registration is not available yet. Please register as a buyer.`
        : "Choose whether you are a buyer, seller or supplier.",
  })
  accountType: AccountType;

  @ApiPropertyOptional({
    description:
      "Token from a buyer's supplier invite link (/register?invite=…). Signing up as a seller with it links you to " +
      "that buyer's supplier entry. Unknown or used tokens are ignored.",
  })
  @IsOptional()
  @MaxLength(100)
  @IsString()
  inviteToken?: string;

  @ApiPropertyOptional({
    enum: CLIENT_TYPES,
    enumName: "ClientType",
    description:
      "Send `MOBILE` from the mobile app. The response then carries `token` and `expiresAt` and no cookie is set. " +
      "Send the token as `Authorization: Bearer <token>`. Leave it out for the portal.",
  })
  @IsOptional()
  @IsIn(CLIENT_TYPES)
  client?: ClientType;
}

@ApiSchema({ name: "User", description: "A portal account (never includes the password hash)." })
export class UserDto {
  @ApiProperty({ format: "uuid" })
  id: string;

  @ApiProperty({ example: "jane@example.com" })
  email: string;

  @ApiProperty({ example: "Jane" })
  firstName: string;

  @ApiProperty({ example: "Farmer" })
  lastName: string;

  @ApiProperty({ enum: ROLES, enumName: "Role", example: "BUYER" })
  role: RoleName;

  @ApiProperty({ example: true, description: "Whether the portal shows this user AI briefs. True unless they turned them off." })
  aiBriefs: boolean;

  @ApiProperty({
    enum: AI_LANGUAGES,
    enumName: "AiLanguage",
    example: "EN",
    description: "The language AI answers (assistant, AI chat and briefs) are written in: EN English, SI Sinhala, TA Tamil.",
  })
  aiLanguage: AiLanguageName;

  @ApiProperty({ format: "date-time" })
  createdAt: string;
}

@ApiSchema({ name: "AuthResponse" })
export class AuthResponseDto {
  @ApiProperty({ type: UserDto })
  user: UserDto;

  @ApiProperty({
    description: "Where the portal should send this user: /admin for admins, /seller for sellers, /supplier for suppliers, /dashboard for buyers.",
    example: "/dashboard",
  })
  redirectTo: string;

  @ApiPropertyOptional({
    description: "Session token for the mobile app. Only present when the request sent `client: MOBILE`. Never sent to the portal.",
  })
  token?: string;

  @ApiPropertyOptional({
    format: "date-time",
    description: "When the token expires. Each request in the second half of its life renews it. Only present with `token`.",
  })
  expiresAt?: string;
}

// Role is deliberately absent: the global ValidationPipe forbids unknown fields, so sending `role` is a 400.
@ApiSchema({ name: "UpdateProfileRequest", description: "Fields to change on your own account. Role can't be changed." })
export class UpdateProfileDto {
  @ApiPropertyOptional({ example: "Jane" })
  @IsOptional()
  @Transform(trim)
  @MaxLength(100)
  @MinLength(1, { message: "Enter your first name." })
  @IsString({ message: "Enter your first name." })
  firstName?: string;

  @ApiPropertyOptional({ example: "Farmer" })
  @IsOptional()
  @Transform(trim)
  @MaxLength(100)
  @MinLength(1, { message: "Enter your last name." })
  @IsString({ message: "Enter your last name." })
  lastName?: string;

  @ApiPropertyOptional({ example: "jane@example.com" })
  @IsOptional()
  @Transform(normalizeEmail)
  @MaxLength(254)
  @IsEmail({}, { message: "Enter a valid email address." })
  email?: string;

  @ApiPropertyOptional({ example: false, description: "Show AI briefs (dashboard, Market, Insights, Selling) in the portal." })
  @IsOptional()
  @IsBoolean({ message: "AI briefs must be true or false." })
  aiBriefs?: boolean;

  @ApiPropertyOptional({
    enum: AI_LANGUAGES,
    enumName: "AiLanguage",
    example: "SI",
    description: "The language AI answers are written in, whatever language you write in: EN English, SI Sinhala, TA Tamil.",
  })
  // Optional, but never null: only a missing field skips the check (null would reach the database).
  @ValidateIf((_, v) => v !== undefined)
  @IsIn(AI_LANGUAGES, { message: "AI language must be EN, SI or TA." })
  aiLanguage?: AiLanguageName;

  @ApiPropertyOptional({ description: "Your current password. Required when changing your email." })
  @IsOptional()
  @MaxLength(200)
  @IsString()
  currentPassword?: string;
}

@ApiSchema({ name: "ChangePasswordRequest" })
export class ChangePasswordDto {
  @ApiProperty()
  @MaxLength(200)
  @MinLength(1, { message: "Enter your current password." })
  @IsString({ message: "Enter your current password." })
  currentPassword: string;

  @ApiProperty({ minLength: 8 })
  @MaxLength(200)
  @MinLength(8, { message: "New password must be at least 8 characters." })
  @IsString({ message: "Enter a new password." })
  newPassword: string;

  @ApiProperty({ description: "Must equal `newPassword`." })
  @Matches("newPassword", { message: "Passwords do not match." })
  @IsString({ message: "Confirm your new password." })
  confirmPassword: string;
}
