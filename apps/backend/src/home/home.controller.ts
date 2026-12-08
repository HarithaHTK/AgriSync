import { Controller, Get, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { AuthGuard, CurrentUser, Roles } from "../auth/auth.guard.js";
import { SESSION_COOKIE } from "../auth/auth.service.js";
import type { User } from "../generated/prisma/client.js";
import { HomeSummaryDto } from "./dto/home.dto.js";
import { HomeService } from "./home.service.js";

@ApiTags("home")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER", "SUPPLIER")
@Controller("home")
export class HomeController {
  constructor(private readonly service: HomeService) {}

  @Get()
  @ApiOperation({
    summary: "What needs you now",
    description:
      "Everything the mobile app's Home shows, in one call: weather warnings, orders and purchases at risk, requests to " +
      "answer, deliveries, harvests coming up, stock to check and what the market is short of. The first few of each, with the total.",
  })
  @ApiOkResponse({ type: HomeSummaryDto })
  summary(@CurrentUser() user: User): Promise<HomeSummaryDto> {
    return this.service.summary(user);
  }
}
