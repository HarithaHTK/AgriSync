import { ApiProperty, ApiSchema } from "@nestjs/swagger";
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
