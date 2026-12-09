import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { AuthGuard, CurrentUser, Roles } from "../auth/auth.guard.js";
import { SESSION_COOKIE } from "../auth/auth.service.js";
import type { User } from "../generated/prisma/client.js";
import { WeatherQueryDto, WeatherResponseDto, WeatherSummaryDto, WeatherSummaryQueryDto } from "./dto/weather.dto.js";
import { WeatherService } from "./weather.service.js";

@ApiTags("weather")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in as an admin." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER", "SUPPLIER")
@Controller("weather")
export class WeatherController {
  constructor(private readonly weather: WeatherService) {}

  @Get("summary")
  @ApiOperation({
    summary: "Current weather for the top bar",
    description:
      "Current conditions at each of your saved locations (default first) and, when lat and lng are sent, where you are " +
      "now. Same cache as the map (about 1 km, 30 minutes).",
  })
  @ApiOkResponse({ type: WeatherSummaryDto })
  @ApiBadRequestResponse({ description: "lat or lng out of range." })
  @ApiServiceUnavailableResponse({ description: "GOOGLE_MAPS_API_KEY isn't set." })
  summary(@CurrentUser() user: User, @Query() query: WeatherSummaryQueryDto): Promise<WeatherSummaryDto> {
    return this.weather.summary(user, query.lat, query.lng);
  }

  @Get()
  @ApiOperation({
    summary: "Weather for the map",
    description:
      "Current conditions and a 10-day forecast from the Google Weather API for the places in one view of the Weather map: " +
      "your locations, your traders' locations, or one point per district across the market. Places within about 1 km " +
      "share a forecast; forecasts are cached for 30 minutes.",
  })
  @ApiOkResponse({ type: WeatherResponseDto })
  @ApiBadRequestResponse({ description: "Unknown view." })
  @ApiServiceUnavailableResponse({ description: "GOOGLE_MAPS_API_KEY isn't set." })
  @ApiBadGatewayResponse({ description: "Google couldn't be reached for any of the places." })
  get(@CurrentUser() user: User, @Query() query: WeatherQueryDto): Promise<WeatherResponseDto> {
    return this.weather.forView(user, query.view);
  }
}
