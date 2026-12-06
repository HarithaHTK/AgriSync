import { ApiProperty, ApiPropertyOptional, ApiSchema, PartialType } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsBoolean, IsNotEmpty, IsNumber, IsOptional, IsString, Max, MaxLength, Min, ValidateIf } from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);
const trimOrNull = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() || null : value);

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({ name: "CreateLocationRequest", description: "A place to save, pinned on the map." })
export class CreateLocationDto {
  @ApiProperty({ example: "Home farm", maxLength: 100 })
  @MaxLength(100, { message: "Name can be at most 100 characters." })
  @IsNotEmpty({ message: "Enter a name for this location." })
  @IsString({ message: "Enter a name for this location." })
  @Transform(trim)
  name: string;

  @ApiProperty({ example: "12 Temple Rd, Dambulla, Sri Lanka", maxLength: 300 })
  @MaxLength(300, { message: "Address can be at most 300 characters." })
  @IsNotEmpty({ message: "Enter the address." })
  @IsString({ message: "Enter the address." })
  @Transform(trim)
  address: string;

  @ApiProperty({ example: 7.8731, minimum: -90, maximum: 90 })
  @Max(90, { message: "Latitude must be between -90 and 90." })
  @Min(-90, { message: "Latitude must be between -90 and 90." })
  @IsNumber({ allowNaN: false, allowInfinity: false }, { message: "Pin the location on the map." })
  latitude: number;

  @ApiProperty({ example: 80.7718, minimum: -180, maximum: 180 })
  @Max(180, { message: "Longitude must be between -180 and 180." })
  @Min(-180, { message: "Longitude must be between -180 and 180." })
  @IsNumber({ allowNaN: false, allowInfinity: false }, { message: "Pin the location on the map." })
  longitude: number;

  @ApiPropertyOptional({ description: "Google Maps place id, when the address came from Places or the geocoder.", nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(300)
  @IsString()
  @Transform(trimOrNull)
  placeId?: string | null;

  @ApiPropertyOptional({ description: "Make this your default location. Your first location is the default automatically." })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

@ApiSchema({ name: "UpdateLocationRequest", description: "Fields to change; omitted fields stay as they are." })
export class UpdateLocationDto extends PartialType(CreateLocationDto) {}

@ApiSchema({ name: "UserLocation", description: "A place you saved." })
export class LocationDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ example: "Home farm" }) name: string;
  @ApiProperty({ example: "12 Temple Rd, Dambulla, Sri Lanka" }) address: string;
  @ApiProperty({ example: 7.8731 }) latitude: number;
  @ApiProperty({ example: 80.7718 }) longitude: number;
  @ApiProperty({ type: String, nullable: true }) placeId: string | null;
  @ApiProperty() isDefault: boolean;
  @ApiProperty({ format: "date-time" }) createdAt: string;
  @ApiProperty({ format: "date-time" }) updatedAt: string;
}
