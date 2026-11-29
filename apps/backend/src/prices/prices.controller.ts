import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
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
import { CreatePriceDto, ListPricesQueryDto, PriceDto, UpdatePriceDto } from "./dto/price.dto.js";
import { PricesService } from "./prices.service.js";

@ApiTags("prices")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not a buyer or seller." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER")
@Controller("prices")
export class PricesController {
  constructor(private readonly prices: PricesService) {}

  @Get()
  @ApiOperation({
    summary: "List your daily unit prices",
    description:
      "One price per product per day, newest first. Saving daily consumption logs that day's price " +
      "automatically (source CONSUMPTION); prices you add or edit are MANUAL and are never overwritten.",
  })
  @ApiOkResponse({ type: [PriceDto] })
  @ApiBadRequestResponse({ description: "Invalid filter." })
  list(@CurrentUser() user: User, @Query() query: ListPricesQueryDto): Promise<PriceDto[]> {
    return this.prices.list(user, query);
  }

  @Post()
  @ApiOperation({ summary: "Add a unit price for a product on a day" })
  @ApiCreatedResponse({ type: PriceDto })
  @ApiBadRequestResponse({ description: "Validation failed, the day is in the future, or the product isn't yours." })
  @ApiConflictResponse({ description: "This product already has a price on that day." })
  create(@CurrentUser() user: User, @Body() dto: CreatePriceDto): Promise<PriceDto> {
    return this.prices.create(user, dto);
  }

  @Patch(":id")
  @ApiOperation({
    summary: "Edit one of your prices",
    description: "Change the day, unit or unit price. The price becomes MANUAL. Consumption records are not changed.",
  })
  @ApiOkResponse({ type: PriceDto })
  @ApiBadRequestResponse({ description: "Validation failed, or the day is in the future." })
  @ApiNotFoundResponse({ description: "No such price of yours." })
  @ApiConflictResponse({ description: "This product already has a price on that day." })
  update(
    @CurrentUser() user: User,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: UpdatePriceDto,
  ): Promise<PriceDto> {
    return this.prices.update(user, id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Delete one of your prices" })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: "No such price of yours." })
  remove(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    return this.prices.remove(user, id);
  }
}
