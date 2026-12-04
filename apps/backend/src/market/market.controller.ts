import { Controller, Get, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { AuthGuard, CurrentUser, Roles } from "../auth/auth.guard.js";
import { SESSION_COOKIE } from "../auth/auth.service.js";
import type { User } from "../generated/prisma/client.js";
import { MarketInsightsDto } from "./dto/market.dto.js";
import { MarketService } from "./market.service.js";

@ApiTags("market")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER", "SUPPLIER")
@Controller("market")
export class MarketController {
  constructor(private readonly service: MarketService) {}

  @Get("insights")
  @ApiOperation({
    summary: "Market demand vs supply",
    description:
      "Per product (grouped by name and unit across users): what open demand posts still need, what open offers have for sale " +
      "now, what's coming to market (offers available from a later day), and whether that covers the need. Plus a week-by-week " +
      "timeline. From the posts and offers you can see on the market, yours included; only totals, never who posted.",
  })
  @ApiOkResponse({ type: MarketInsightsDto })
  insights(@CurrentUser() user: User): Promise<MarketInsightsDto> {
    return this.service.insights(user);
  }
}
