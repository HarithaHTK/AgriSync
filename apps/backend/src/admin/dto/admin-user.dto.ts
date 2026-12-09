import { ApiProperty, ApiPropertyOptional, ApiSchema } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsOptional, IsString, MaxLength } from "class-validator";
import { UserDto } from "../../auth/dto/auth.dto.js";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

@ApiSchema({ name: "AdminUser", description: "A portal account as admins see it: the user plus access and sign-in details." })
export class AdminUserDto extends UserDto {
  @ApiProperty({
    type: String,
    format: "date-time",
    nullable: true,
    description: "When an admin suspended the account; null while it's active. A suspended account can't sign in.",
  })
  suspendedAt: string | null;

  @ApiProperty({ type: String, nullable: true, description: "Why the account was suspended, if the admin gave a reason." })
  suspendedReason: string | null;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "When the user last signed in; null if never." })
  lastLoginAt: string | null;
}

@ApiSchema({ name: "SuspendUserRequest" })
export class SuspendUserDto {
  @ApiPropertyOptional({ example: "Unpaid invoices", description: "Why the account is suspended (shown to admins only)." })
  @IsOptional()
  @Transform(trim)
  @MaxLength(500, { message: "Reason must be at most 500 characters." })
  @IsString({ message: "Reason must be text." })
  reason?: string;
}
