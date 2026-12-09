import { ApiProperty, ApiPropertyOptional, ApiSchema } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsOptional, IsString, IsUUID, MaxLength } from "class-validator";

export const BULK_MAX = 200;

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({ name: "BulkIdsRequest", description: `Up to ${BULK_MAX} ids to act on at once.` })
export class BulkIdsDto {
  @ApiProperty({ type: [String], format: "uuid", minItems: 1, maxItems: BULK_MAX })
  @IsUUID("all", { each: true, message: "Choose rows from the list." })
  @ArrayMaxSize(BULK_MAX, { message: `Choose at most ${BULK_MAX} at a time.` })
  @ArrayMinSize(1, { message: "Choose at least one." })
  @IsArray({ message: "Choose at least one." })
  ids: string[];
}

@ApiSchema({ name: "BulkSuspendRequest" })
export class BulkSuspendDto extends BulkIdsDto {
  @ApiPropertyOptional({ example: "Spam accounts", description: "Why they're suspended (shown to admins only), for all of them." })
  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @MaxLength(500, { message: "Reason must be at most 500 characters." })
  @IsString()
  reason?: string;
}

@ApiSchema({ name: "BulkFailure", description: "One row that wasn't changed, and why." })
export class BulkFailureDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ example: "Jane Admin", description: "Who it is, or the id if they no longer exist." }) name: string;
  @ApiProperty({ example: "You can't delete your own account." }) reason: string;
}

@ApiSchema({
  name: "BulkResult",
  description: "Each row is handled on its own: the ones that could be done are, the rest are listed with the reason.",
})
export class BulkResultDto {
  @ApiProperty({ type: [String], format: "uuid", description: "Ids that were changed." }) done: string[];
  @ApiProperty({ type: [BulkFailureDto] }) failed: BulkFailureDto[];
}
