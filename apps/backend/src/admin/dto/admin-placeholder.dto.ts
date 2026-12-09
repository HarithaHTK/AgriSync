import { ApiProperty, ApiPropertyOptional, ApiSchema } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsEmail, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateIf } from "class-validator";
import { ROLES, type RoleName } from "../../auth/dto/auth.dto.js";

@ApiSchema({ name: "AdminPlaceholderAddedBy", description: "The user who first added the placeholder." })
export class PlaceholderAddedByDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ example: "Jane Buyer" }) name: string;
  @ApiProperty() email: string;
}

@ApiSchema({ name: "AdminPlaceholderInvite", description: "The pending account invite for the placeholder's email." })
export class PlaceholderInviteDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ enum: ROLES, enumName: "Role" }) role: RoleName;
  @ApiProperty({ format: "date-time" }) expiresAt: string;
}

@ApiSchema({
  name: "AdminPlaceholder",
  description:
    "A trader users added who isn't on AgriSync yet: one per email. It goes away when someone signs up (or accepts an " +
    "invite) with that email, and their traders are linked to the new account.",
})
export class AdminPlaceholderDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ example: "Green Farm" }) name: string;
  @ApiProperty({ example: "greenfarm@example.com" }) email: string;
  @ApiProperty({ type: String, nullable: true }) phone: string | null;
  @ApiProperty({ type: String, nullable: true }) location: string | null;
  @ApiProperty({ type: PlaceholderAddedByDto, nullable: true, description: "Null if that account was deleted." })
  addedBy: PlaceholderAddedByDto | null;
  @ApiProperty({ description: "How many users have them in their traders." }) traderCount: number;
  @ApiProperty({ type: PlaceholderInviteDto, nullable: true, description: "Set while an invite for their email is pending." })
  invite: PlaceholderInviteDto | null;
  @ApiProperty({ format: "date-time" }) createdAt: string;
}

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);
/** Empty strings clear optional text fields. */
const trimOrNull = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() || null : value);

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({ name: "UpdatePlaceholderRequest", description: "Fields to change; omitted fields stay as they are." })
export class UpdatePlaceholderDto {
  @ApiPropertyOptional({ example: "Green Farm", maxLength: 100 })
  @IsOptional()
  @MaxLength(100, { message: "Name can be at most 100 characters." })
  @IsNotEmpty({ message: "Enter their name." })
  @IsString({ message: "Enter their name." })
  @Transform(trim)
  name?: string;

  @ApiPropertyOptional({
    example: "greenfarm@example.com",
    maxLength: 254,
    description: "Must not be an AgriSync user's or another placeholder's. Every trader linked to the placeholder gets it too.",
  })
  @IsOptional()
  @MaxLength(254, { message: "Email can be at most 254 characters." })
  @IsEmail({}, { message: "Enter a valid email address." })
  @Transform(({ value }) => (typeof value === "string" ? value.trim().toLowerCase() : value))
  email?: string;

  @ApiPropertyOptional({ example: "0771234567", maxLength: 30, nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(30, { message: "Phone can be at most 30 characters." })
  @IsString({ message: "Phone must be text." })
  @Transform(trimOrNull)
  phone?: string | null;

  @ApiPropertyOptional({ example: "Dambulla", maxLength: 100, nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(100, { message: "Location can be at most 100 characters." })
  @IsString({ message: "Location must be text." })
  @Transform(trimOrNull)
  location?: string | null;
}
