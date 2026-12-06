import { ApiProperty, ApiPropertyOptional, ApiSchema, PartialType } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsBoolean, IsNotEmpty, IsNumber, IsOptional, IsString, Max, MaxLength, Min, ValidateIf } from "class-validator";
import { SRI_LANKA_BOUNDS } from "../regions.js";

const OUTSIDE = "Pick a place in Sri Lanka.";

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

  @ApiProperty({
    example: "12 Temple Rd, Dambulla 21100, Sri Lanka",
    maxLength: 300,
    description: "The formatted address: Google's, or built from the parts when Google has none.",
  })
  @MaxLength(300, { message: "Address can be at most 300 characters." })
  @IsNotEmpty({ message: "Enter the address." })
  @IsString({ message: "Enter the address." })
  @Transform(trim)
  address: string;

  @ApiProperty({ example: "12 Temple Road", maxLength: 150 })
  @MaxLength(150, { message: "Address line 1 can be at most 150 characters." })
  @IsNotEmpty({ message: "Enter address line 1." })
  @IsString({ message: "Enter address line 1." })
  @Transform(trim)
  addressLine1: string;

  @ApiPropertyOptional({ example: "Kandalama", maxLength: 150, nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(150, { message: "Address line 2 can be at most 150 characters." })
  @IsString()
  @Transform(trimOrNull)
  addressLine2?: string | null;

  @ApiProperty({ example: "Dambulla", description: "A city of `district` (GET /locations/regions)." })
  @MaxLength(100)
  @IsNotEmpty({ message: "Choose the city." })
  @IsString({ message: "Choose the city." })
  @Transform(trim)
  city: string;

  @ApiProperty({ example: "Matale", description: "A district of `province`." })
  @MaxLength(100)
  @IsNotEmpty({ message: "Choose the district." })
  @IsString({ message: "Choose the district." })
  @Transform(trim)
  district: string;

  @ApiProperty({ example: "Central", description: "A province of Sri Lanka." })
  @MaxLength(100)
  @IsNotEmpty({ message: "Choose the province." })
  @IsString({ message: "Choose the province." })
  @Transform(trim)
  province: string;

  @ApiProperty({ example: 7.8731, minimum: SRI_LANKA_BOUNDS.minLat, maximum: SRI_LANKA_BOUNDS.maxLat, description: "Must be in Sri Lanka." })
  @Max(SRI_LANKA_BOUNDS.maxLat, { message: OUTSIDE })
  @Min(SRI_LANKA_BOUNDS.minLat, { message: OUTSIDE })
  @IsNumber({ allowNaN: false, allowInfinity: false }, { message: "Pin the location on the map." })
  latitude: number;

  @ApiProperty({ example: 80.6511, minimum: SRI_LANKA_BOUNDS.minLng, maximum: SRI_LANKA_BOUNDS.maxLng, description: "Must be in Sri Lanka." })
  @Max(SRI_LANKA_BOUNDS.maxLng, { message: OUTSIDE })
  @Min(SRI_LANKA_BOUNDS.minLng, { message: OUTSIDE })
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
  @ApiProperty({ example: "12 Temple Rd, Dambulla 21100, Sri Lanka", description: "Formatted address." }) address: string;
  @ApiProperty({ type: String, nullable: true, description: "Null only on locations saved before address parts existed." }) addressLine1: string | null;
  @ApiProperty({ type: String, nullable: true }) addressLine2: string | null;
  @ApiProperty({ type: String, nullable: true, example: "Dambulla" }) city: string | null;
  @ApiProperty({ type: String, nullable: true, example: "Matale" }) district: string | null;
  @ApiProperty({ type: String, nullable: true, example: "Central" }) province: string | null;
  @ApiProperty({ example: "Sri Lanka" }) country: string;
  @ApiProperty({ example: 7.8731 }) latitude: number;
  @ApiProperty({ example: 80.7718 }) longitude: number;
  @ApiProperty({ type: String, nullable: true }) placeId: string | null;
  @ApiProperty() isDefault: boolean;
  @ApiProperty({ format: "date-time" }) createdAt: string;
  @ApiProperty({ format: "date-time" }) updatedAt: string;
}

@ApiSchema({ name: "SriLankaProvince" })
export class ProvinceDto {
  @ApiProperty() id: number;
  @ApiProperty({ example: "Central" }) name: string;
}

@ApiSchema({ name: "SriLankaDistrict" })
export class DistrictDto {
  @ApiProperty() id: number;
  @ApiProperty() provinceId: number;
  @ApiProperty({ example: "Matale" }) name: string;
}

@ApiSchema({ name: "SriLankaCity" })
export class CityDto {
  @ApiProperty() id: number;
  @ApiProperty() districtId: number;
  @ApiProperty({ example: "Dambulla" }) name: string;
  @ApiProperty({ type: String, nullable: true, example: "21100" }) postcode: string | null;
  @ApiProperty({ type: Number, nullable: true }) lat: number | null;
  @ApiProperty({ type: Number, nullable: true }) lng: number | null;
}

@ApiSchema({ name: "SriLankaRegions", description: "Provinces, districts and cities for address dropdowns." })
export class RegionsDto {
  @ApiProperty({ example: "Sri Lanka" }) country: string;
  @ApiProperty({ type: [ProvinceDto] }) provinces: ProvinceDto[];
  @ApiProperty({ type: [DistrictDto] }) districts: DistrictDto[];
  @ApiProperty({ type: [CityDto] }) cities: CityDto[];
}

/** Which side of the market a location's owner is on. Suppliers sell, so they count as sellers. */
export const MARKET_SIDES = ["BUYER", "SELLER"] as const;
export type MarketSide = (typeof MARKET_SIDES)[number];

@ApiSchema({
  name: "MarketLocation",
  description: "A saved location somewhere in the market. No owner details; coordinates are rounded to about 1 km.",
})
export class MarketLocationDto {
  @ApiProperty({ enum: MARKET_SIDES, description: "BUYER, or SELLER for sellers and suppliers." }) side: MarketSide;
  @ApiProperty({ type: String, nullable: true, example: "Dambulla" }) city: string | null;
  @ApiProperty({ type: String, nullable: true, example: "Matale" }) district: string | null;
  @ApiProperty({ type: String, nullable: true, example: "Central" }) province: string | null;
  @ApiProperty({ example: 7.87, description: "Rounded to 2 decimals." }) latitude: number;
  @ApiProperty({ example: 80.65, description: "Rounded to 2 decimals." }) longitude: number;
}

@ApiSchema({ name: "TraderLocation", description: "A saved location of one of your traders who is an AgriSync user." })
export class TraderLocationDto extends MarketLocationDto {
  @ApiProperty({ format: "uuid", description: "Your trader record." }) traderId: string;
  @ApiProperty({ example: "Nimal Perera", description: "The name in your traders list." }) traderName: string;
}
