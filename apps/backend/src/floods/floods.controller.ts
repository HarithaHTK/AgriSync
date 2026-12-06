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
import { FloodQueryDto, FloodResponseDto } from "./dto/flood.dto.js";
import { FloodsService } from "./floods.service.js";

@ApiTags("floods")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in as an admin." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER", "SUPPLIER")
@Controller("floods")
export class FloodsController {
  constructor(private readonly floods: FloodsService) {}

  @Get()
  @ApiOperation({
    summary: "Flood warnings for the map",
    description:
      "Flood warnings and predictions from the Google Flood Forecasting API (Flood Hub) for the places in one view of the " +
      "Weather map: each place's nearest river gauge within 25 km, with its latest severity, trend and forecast window, " +
      "and a per-day predicted severity when the gauge's forecast and thresholds are available. Also every gauge in Sri " +
      "Lanka with a warning. Cached for 30 minutes.",
  })
  @ApiOkResponse({ type: FloodResponseDto })
  @ApiBadRequestResponse({ description: "Unknown view." })
  @ApiServiceUnavailableResponse({
    description: "GOOGLE_MAPS_API_KEY isn't set, or the Flood Forecasting API isn't enabled for the project (it's waitlist-only).",
  })
  @ApiBadGatewayResponse({ description: "Google couldn't be reached." })
  get(@CurrentUser() user: User, @Query() query: FloodQueryDto): Promise<FloodResponseDto> {
    return this.floods.forView(user, query.view);
  }
}
