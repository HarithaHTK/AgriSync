import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, UseGuards } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { AuthGuard, CurrentUser, Roles } from "../auth/auth.guard.js";
import { SESSION_COOKIE } from "../auth/auth.service.js";
import type { User } from "../generated/prisma/client.js";
import { CreateProducePlanDto, ProduceInsightsDto, ProducePlanDto, UpdateProducePlanDto, UpdateProducePlanStatusDto } from "./dto/produce-plan.dto.js";
import { ProducePlansService } from "./produce-plans.service.js";

@ApiTags("produce-plans")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not a supplier." })
@UseGuards(AuthGuard)
@Roles("SUPPLIER")
@Controller("produce-plans")
export class ProducePlansController {
  constructor(private readonly plans: ProducePlansService) {}

  @Get()
  @ApiOperation({
    summary: "Your produce plans",
    description: "What you plan to grow and where each crop is, latest harvest first, with its offers on the market and the lot its harvest became.",
  })
  @ApiOkResponse({ type: [ProducePlanDto] })
  list(@CurrentUser() user: User): Promise<ProducePlanDto[]> {
    return this.plans.list(user);
  }

  @Get("insights")
  @ApiOperation({
    summary: "Your produce at a glance",
    description:
      "Worked out from your produce plans: per product (in its unit) what's growing, committed, uncommitted, on the " +
      "market, harvested (with yield against what was expected), failed or at risk; plans per status; and what comes " +
      "to harvest in each of the next 8 weeks (Sri Lanka time).",
  })
  @ApiOkResponse({ type: ProduceInsightsDto })
  insights(@CurrentUser() user: User): Promise<ProduceInsightsDto> {
    return this.plans.insights(user);
  }

  @Post()
  @ApiOperation({
    summary: "Plan a crop",
    description:
      "Starts PLANNED. It shows under My stocks → Incoming as your own produce until it's harvested, and can go on the market " +
      "right away (POST /offers with producePlanId).",
  })
  @ApiCreatedResponse({ type: ProducePlanDto })
  @ApiBadRequestResponse({ description: "Validation failed." })
  create(@CurrentUser() user: User, @Body() dto: CreateProducePlanDto): Promise<ProducePlanDto> {
    return this.plans.create(user, dto);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Change a produce plan's details" })
  @ApiOkResponse({ type: ProducePlanDto })
  @ApiBadRequestResponse({ description: "Validation failed, the crop is harvested, or it's on the market and the change doesn't fit the offer." })
  @ApiNotFoundResponse({ description: "Not one of your produce plans." })
  update(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateProducePlanDto): Promise<ProducePlanDto> {
    return this.plans.update(user, id, dto);
  }

  @Post(":id/status")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Update the crop's status",
    description:
      "PLANNED, PLANTED and GROWING can move back and forth. HARVESTED puts the harvest into your stock as a lot awaiting its " +
      "quality check (it then flows like any stock: orders, market) and is final. FAILED closes its offers on the market; " +
      "accepted requests stay as orders.",
  })
  @ApiOkResponse({ type: ProducePlanDto })
  @ApiBadRequestResponse({ description: "Validation failed, or the crop is already harvested." })
  @ApiConflictResponse({ description: "The crop was harvested meanwhile." })
  @ApiNotFoundResponse({ description: "Not one of your produce plans." })
  setStatus(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateProducePlanStatusDto): Promise<ProducePlanDto> {
    return this.plans.setStatus(user, id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Delete a produce plan", description: "Only while no one has requested it on the market. Its offers are deleted too." })
  @ApiNoContentResponse({ description: "Deleted." })
  @ApiBadRequestResponse({ description: "Harvested, or someone has requested it." })
  @ApiNotFoundResponse({ description: "Not one of your produce plans." })
  remove(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string): Promise<void> {
    return this.plans.remove(user, id);
  }
}
