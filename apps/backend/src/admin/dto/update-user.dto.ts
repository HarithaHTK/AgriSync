import { ApiPropertyOptional, ApiSchema } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { ROLES, type RoleName } from "../../auth/dto/auth.dto.js";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);
const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim().toLowerCase() : value;

// Every field is optional: only the fields sent are changed.
// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({ name: "UpdateUserRequest", description: "Fields to change; omitted fields are left as they are." })
export class UpdateUserDto {
  @ApiPropertyOptional({ example: "Jane" })
  @IsOptional()
  @Transform(trim)
  @MaxLength(100)
  @MinLength(1, { message: "First name can't be empty." })
  @IsString({ message: "First name can't be empty." })
  firstName?: string;

  @ApiPropertyOptional({ example: "Farmer" })
  @IsOptional()
  @Transform(trim)
  @MaxLength(100)
  @MinLength(1, { message: "Last name can't be empty." })
  @IsString({ message: "Last name can't be empty." })
  lastName?: string;

  @ApiPropertyOptional({ example: "jane@example.com" })
  @IsOptional()
  @Transform(normalizeEmail)
  @MaxLength(254)
  @IsEmail({}, { message: "Enter a valid email address." })
  email?: string;

  @ApiPropertyOptional({
    enum: ROLES,
    enumName: "Role",
    description: "Admins can assign any role, including SELLER (even while seller self-registration is closed).",
  })
  @IsOptional()
  @IsIn(ROLES, { message: "Role must be Admin, Buyer or Seller." })
  role?: RoleName;

  @ApiPropertyOptional({
    minLength: 8,
    description: "Sets a new password and signs the user out everywhere.",
  })
  @IsOptional()
  @MaxLength(200)
  @MinLength(8, { message: "New password must be at least 8 characters." })
  @IsString({ message: "New password must be at least 8 characters." })
  password?: string;
}
