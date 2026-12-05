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
import { CreateSupplyDto, ListSuppliesQueryDto, SupplyDto, UpdateSupplyDto, UpdateSupplyStatusDto } from "./dto/supply.dto.js";
import { SupplyDemandService } from "./supply-demand.service.js";

@ApiTags("supply & demand")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER", "SUPPLIER")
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
    summary: "Record an expected supply against a demand",
    description: "New supplies start PENDING and may be dated in the future. Quantity is in the demand's unit. For a demand filled in portions, say which portion it fills; several " +
      "suppliers can share a demand or portion. Supplying more than needed is allowed (it shows as over-supplied).",
  })
  @ApiCreatedResponse({ type: SupplyDto })
  @ApiBadRequestResponse({ description: "Validation failed, no portion was chosen for a portioned demand, or the demand/portion isn't yours." })
  create(@CurrentUser() user: User, @Body() dto: CreateSupplyDto): Promise<SupplyDto> {
    return this.service.createSupply(user, dto);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Edit one of your supplies" })
  @ApiOkResponse({ type: SupplyDto })
  @ApiBadRequestResponse({ description: "Validation failed, a supplied supply dated in the future or without a unit price, or the portion isn't the demand's." })
  @ApiNotFoundResponse({ description: "No such supply of yours." })
  update(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string, @Body() dto: UpdateSupplyDto): Promise<SupplyDto> {
    return this.service.updateSupply(user, id, dto);
  }

  @Patch(":id/status")
  @ApiOperation({
    summary: "Change a supply's status",
    description:
      "PENDING, AGREED, SUPPLIED or CANCELLED. Marking it SUPPLIED adds a daily consumption record (quantity × unit " +
      "price) and logs that day's price; moving it away from SUPPLIED removes that record. Only SUPPLIED counts as delivered.",
  })
  @ApiOkResponse({ type: SupplyDto })
  @ApiBadRequestResponse({ description: "Invalid status, no unit price for SUPPLIED, or a future day for SUPPLIED." })
  @ApiNotFoundResponse({ description: "No such supply of yours." })
  updateStatus(
    @CurrentUser() user: User,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateSupplyStatusDto,
  ): Promise<SupplyDto> {
    return this.service.updateSupplyStatus(user, id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Delete one of your supplies",
    description: "If it was SUPPLIED, the consumption record it created is deleted too.",
  })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: "No such supply of yours." })
  remove(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    return this.service.removeSupply(user, id);
  }
}
