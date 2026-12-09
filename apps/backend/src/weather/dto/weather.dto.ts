import { ApiProperty, ApiPropertyOptional, ApiSchema } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsIn, IsNumber, IsOptional, Max, Min } from "class-validator";
import { MAP_VIEWS, type MapView } from "../../common/map-views.js";

export const WEATHER_VIEWS = MAP_VIEWS;
export type WeatherView = MapView;

export class WeatherQueryDto {
  @ApiProperty({
    enum: WEATHER_VIEWS,
    description: "mine: your saved locations. traders: your traders' locations. market: one point per district across the market. " +
      "country: all 25 districts of Sri Lanka, at the centre of each.",
  })
  @IsIn(WEATHER_VIEWS, { message: "view must be mine, traders or market." })
  view: WeatherView;
}

@ApiSchema({ name: "WeatherNow", description: "Current conditions (metric)." })
export class WeatherNowDto {
  @ApiProperty({ type: String, nullable: true, example: "PARTLY_CLOUDY" }) condition: string | null;
  @ApiProperty({ type: String, nullable: true, example: "Partly cloudy" }) description: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'Add ".svg", or "_dark.svg" on dark backgrounds.' }) iconUri: string | null;
  @ApiProperty({ type: Boolean, nullable: true }) isDaytime: boolean | null;
  @ApiProperty({ type: Number, nullable: true, example: 29.4, description: "°C" }) temperature: number | null;
  @ApiProperty({ type: Number, nullable: true, description: "°C" }) feelsLike: number | null;
  @ApiProperty({ type: Number, nullable: true, description: "%" }) humidity: number | null;
  @ApiProperty({ type: Number, nullable: true, description: "Chance of rain, %" }) rainChance: number | null;
  @ApiProperty({ type: Number, nullable: true }) windKph: number | null;
  @ApiProperty({ type: String, nullable: true, example: "SOUTH_WEST" }) windDirection: string | null;
}

@ApiSchema({ name: "WeatherDay", description: "One day of the forecast (metric)." })
export class WeatherDayDto {
  @ApiProperty({ example: "2026-12-07", description: "Local date." }) date: string;
  @ApiProperty({ type: String, nullable: true }) condition: string | null;
  @ApiProperty({ type: String, nullable: true }) description: string | null;
  @ApiProperty({ type: String, nullable: true, description: "Daytime icon." }) iconUri: string | null;
  @ApiProperty({ type: Number, nullable: true, description: "°C" }) maxTemp: number | null;
  @ApiProperty({ type: Number, nullable: true, description: "°C" }) minTemp: number | null;
  @ApiProperty({ type: Number, nullable: true, description: "Higher of the day and night chance of rain, %" }) rainChance: number | null;
  @ApiProperty({ type: Number, nullable: true, description: "Day + night precipitation, mm" }) rainMm: number | null;
  @ApiProperty({ type: Number, nullable: true, description: "%" }) humidity: number | null;
  @ApiProperty({ type: Number, nullable: true }) windKph: number | null;
}

@ApiSchema({ name: "WeatherPoint", description: "Weather at one place on the map." })
export class WeatherPointDto {
  @ApiProperty({
    example: "7.87,80.65",
    description: 'Coordinates rounded to 2 decimals ("lat,lng") for mine and traders; "district:<name>" for market.',
  })
  key: string;
  @ApiProperty({ example: "Home farm" }) label: string;
  @ApiProperty() latitude: number;
  @ApiProperty() longitude: number;
  @ApiProperty({ type: WeatherNowDto, nullable: true, description: "Null when Google couldn't be reached for this place." })
  now: WeatherNowDto | null;
  @ApiProperty({ type: [WeatherDayDto], description: "Up to 10 days, starting today." }) days: WeatherDayDto[];
}

@ApiSchema({ name: "WeatherResponse" })
export class WeatherResponseDto {
  @ApiProperty({ format: "date-time" }) fetchedAt: string;
  @ApiProperty({ type: [WeatherPointDto] }) points: WeatherPointDto[];
}

export class WeatherSummaryQueryDto {
  @ApiPropertyOptional({ example: 6.93, description: "Your current position (with lng): adds `current`." })
  @IsOptional()
  @Max(90, { message: "lat must be between -90 and 90." })
  @Min(-90, { message: "lat must be between -90 and 90." })
  @IsNumber({}, { message: "lat must be a number." })
  @Type(() => Number)
  lat?: number;

  @ApiPropertyOptional({ example: 79.86 })
  @IsOptional()
  @Max(180, { message: "lng must be between -180 and 180." })
  @Min(-180, { message: "lng must be between -180 and 180." })
  @IsNumber({}, { message: "lng must be a number." })
  @Type(() => Number)
  lng?: number;
}

@ApiSchema({ name: "WeatherSpot", description: "Current weather at one of your locations, or where you are now." })
export class WeatherSpotDto {
  @ApiProperty({ format: "uuid", type: String, nullable: true, description: "Your saved location; null for where you are now." }) id: string | null;
  @ApiProperty({ example: "Home farm" }) name: string;
  @ApiProperty() isDefault: boolean;
  @ApiProperty() latitude: number;
  @ApiProperty() longitude: number;
  @ApiProperty({ type: WeatherNowDto, nullable: true, description: "Null when Google couldn't be reached for this place." })
  now: WeatherNowDto | null;
}

@ApiSchema({ name: "WeatherSummary", description: "Current weather where you are and at each of your saved locations (default first)." })
export class WeatherSummaryDto {
  @ApiProperty({ format: "date-time" }) fetchedAt: string;
  @ApiProperty({ type: WeatherSpotDto, nullable: true, description: "Where you are now, when lat and lng were sent." })
  current: WeatherSpotDto | null;
  @ApiProperty({ type: [WeatherSpotDto] }) locations: WeatherSpotDto[];
}
