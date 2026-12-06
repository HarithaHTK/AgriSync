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
import { WeatherQueryDto, WeatherResponseDto } from "./dto/weather.dto.js";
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
  @ApiServiceUnavailableResponse({ description: "GOOGLE_WEATHER_API_KEY isn't set." })
  @ApiBadGatewayResponse({ description: "Google couldn't be reached for any of the places." })
  get(@CurrentUser() user: User, @Query() query: WeatherQueryDto): Promise<WeatherResponseDto> {
    return this.weather.forView(user, query.view);
  }
}
