import { ApiProperty, ApiSchema } from "@nestjs/swagger";
import { IsIn } from "class-validator";
import { MAP_VIEWS, type MapView } from "../../common/map-views.js";
import { FLOOD_SEVERITIES, FLOOD_TRENDS, type FloodSeverity, type FloodTrend } from "../normalise.js";

export class FloodQueryDto {
  @ApiProperty({
    enum: MAP_VIEWS,
    description: "mine: your saved locations. traders: your traders' locations. market: one point per district across the market. " +
      "country: all 25 districts of Sri Lanka, at the centre of each.",
  })
  @IsIn(MAP_VIEWS, { message: "view must be mine, traders or market." })
  view: MapView;
}

@ApiSchema({ name: "FloodStatus", description: "Latest flood status at the river gauge nearest a place." })
export class FloodStatusDto {
  @ApiProperty({ enum: FLOOD_SEVERITIES }) severity: FloodSeverity;
  @ApiProperty({ enum: FLOOD_TRENDS, nullable: true, description: "Forecast water level trend." }) trend: FloodTrend | null;
  @ApiProperty({ type: Number, nullable: true, description: "Expected change in water level, metres (lower bound)." }) changeMinM: number | null;
  @ApiProperty({ type: Number, nullable: true, description: "Expected change in water level, metres (upper bound)." }) changeMaxM: number | null;
  @ApiProperty({ type: String, nullable: true, format: "date-time", description: "Start of the forecast window." }) forecastStart: string | null;
  @ApiProperty({ type: String, nullable: true, format: "date-time", description: "End of the forecast window." }) forecastEnd: string | null;
  @ApiProperty({ type: String, nullable: true, format: "date-time" }) issuedAt: string | null;
  @ApiProperty() gaugeId: string;
  @ApiProperty({ type: String, nullable: true, example: "Kelani Ganga" }) river: string | null;
  @ApiProperty({ type: String, nullable: true }) siteName: string | null;
  @ApiProperty({ example: 4.2, description: "Distance from the place to the gauge, km." }) distanceKm: number;
}

@ApiSchema({ name: "FloodDay", description: "Predicted flood severity on one local date." })
export class FloodDayDto {
  @ApiProperty({ example: "2026-12-08" }) date: string;
  @ApiProperty({ enum: FLOOD_SEVERITIES }) severity: FloodSeverity;
}

@ApiSchema({ name: "FloodPoint", description: "Flood outlook at one place on the map." })
export class FloodPointDto {
  @ApiProperty({ example: "7.87,80.65", description: 'Same keys as GET /weather: "lat,lng" (2 decimals) or "district:<name>".' }) key: string;
  @ApiProperty() label: string;
  @ApiProperty() latitude: number;
  @ApiProperty() longitude: number;
  @ApiProperty({ type: FloodStatusDto, nullable: true, description: "Null when no forecast gauge is close enough (25 km; for country districts, the worst gauge within 30 km)." }) status: FloodStatusDto | null;
  @ApiProperty({ type: [FloodDayDto], description: "Predicted severity per day from the gauge forecast; empty when unavailable." })
  days: FloodDayDto[];
}

@ApiSchema({ name: "FloodAlert", description: "A river gauge in Sri Lanka with a flood warning." })
export class FloodAlertDto {
  @ApiProperty() gaugeId: string;
  @ApiProperty() latitude: number;
  @ApiProperty() longitude: number;
  @ApiProperty({ enum: FLOOD_SEVERITIES }) severity: FloodSeverity;
  @ApiProperty({ enum: FLOOD_TRENDS, nullable: true }) trend: FloodTrend | null;
  @ApiProperty({ type: String, nullable: true }) river: string | null;
  @ApiProperty({ type: String, nullable: true }) siteName: string | null;
  @ApiProperty({ type: String, nullable: true, format: "date-time" }) forecastEnd: string | null;
}

@ApiSchema({ name: "FloodResponse" })
export class FloodResponseDto {
  @ApiProperty({ format: "date-time" }) fetchedAt: string;
  @ApiProperty({ type: [FloodPointDto] }) points: FloodPointDto[];
  @ApiProperty({ type: [FloodAlertDto], description: "Every gauge in Sri Lanka with a warning (above normal or worse), worst first." })
  alerts: FloodAlertDto[];
}
