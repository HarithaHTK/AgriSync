import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from "@nestjs/common";
import {
  ApiBadRequestResponse,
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
import { CreateDemandDto, DemandDto, ListDemandsQueryDto, UpdateDemandDto } from "./dto/demand.dto.js";
import { SupplyDemandService } from "./supply-demand.service.js";

@ApiTags("supply & demand")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER", "SUPPLIER")
@Controller("demands")
export class DemandsController {
  constructor(private readonly service: SupplyDemandService) {}

  @Get()
  @ApiOperation({
    summary: "List your demands",
    description: "Newest period first, each with its portions and how much has been supplied so far.",
  })
  @ApiOkResponse({ type: [DemandDto] })
  @ApiBadRequestResponse({ description: "Invalid filter." })
  list(@CurrentUser() user: User, @Query() query: ListDemandsQueryDto): Promise<DemandDto[]> {
    return this.service.listDemands(user, query);
  }

  @Post()
  @ApiOperation({
    summary: "Add a daily, weekly or monthly demand",
    description:
      "Weekly and monthly demands can be filled at once or in portions (each a day inside the period and a " +
      "quantity; together they must add up to the demand's quantity). Daily demands are always filled at once.",
  })
  @ApiCreatedResponse({ type: DemandDto })
  @ApiBadRequestResponse({ description: "Validation failed, portions don't fit the period or add up, or the product isn't yours." })
  create(@CurrentUser() user: User, @Body() dto: CreateDemandDto): Promise<DemandDto> {
    return this.service.createDemand(user, dto);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Edit one of your demands" })
  @ApiOkResponse({ type: DemandDto })
  @ApiBadRequestResponse({ description: "Validation failed, or portions don't fit the period or add up." })
  @ApiNotFoundResponse({ description: "No such demand of yours." })
  update(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string, @Body() dto: UpdateDemandDto): Promise<DemandDto> {
    return this.service.updateDemand(user, id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Delete one of your demands", description: "Its portions and supplies are deleted too." })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: "No such demand of yours." })
  remove(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    return this.service.removeDemand(user, id);
  }
}
