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
import { CreateSupplyDto, ListSuppliesQueryDto, SupplyDto, UpdateSupplyDto } from "./dto/supply.dto.js";
import { SupplyDemandService } from "./supply-demand.service.js";

@ApiTags("supply & demand")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not a buyer or seller." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER")
@Controller("supplies")
export class SuppliesController {
  constructor(private readonly service: SupplyDemandService) {}

  @Get()
  @ApiOperation({ summary: "List supplies recorded against your demands", description: "Newest first." })
  @ApiOkResponse({ type: [SupplyDto] })
  @ApiBadRequestResponse({ description: "Invalid filter." })
  list(@CurrentUser() user: User, @Query() query: ListSuppliesQueryDto): Promise<SupplyDto[]> {
    return this.service.listSupplies(user, query);
  }

  @Post()
  @ApiOperation({
    summary: "Record a supply against a demand",
    description: "Quantity is in the demand's unit. For a demand filled in portions, say which portion it fills; several " +
      "suppliers can share a demand or portion. Supplying more than needed is allowed (it shows as over-supplied).",
  })
  @ApiCreatedResponse({ type: SupplyDto })
  @ApiBadRequestResponse({ description: "Validation failed, the day is in the future, no portion was chosen for a portioned demand, or the demand/portion isn't yours." })
  create(@CurrentUser() user: User, @Body() dto: CreateSupplyDto): Promise<SupplyDto> {
    return this.service.createSupply(user, dto);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Edit one of your supplies" })
  @ApiOkResponse({ type: SupplyDto })
  @ApiBadRequestResponse({ description: "Validation failed, the day is in the future, or the portion isn't the demand's." })
  @ApiNotFoundResponse({ description: "No such supply of yours." })
  update(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string, @Body() dto: UpdateSupplyDto): Promise<SupplyDto> {
    return this.service.updateSupply(user, id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Delete one of your supplies" })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: "No such supply of yours." })
  remove(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    return this.service.removeSupply(user, id);
  }
}
