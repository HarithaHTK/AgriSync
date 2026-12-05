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
import { ImportCsvDto, ImportPreviewDto, ImportResultDto } from "../common/import.js";
import { CreatePriceDto, ListPricesQueryDto, PriceDto, UpdatePriceDto } from "./dto/price.dto.js";
import { PricesService } from "./prices.service.js";

@ApiTags("prices")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER", "SUPPLIER")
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

  @Post("import/preview")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Check a price CSV (nothing is saved)",
    description:
      "Columns: date* (YYYY-MM-DD, not in the future), product*, unit, unit_price* (Rs. per unit). Each row comes " +
      "back ACCEPTED with notes (e.g. a new product will be created, an existing price for that day will be " +
      "replaced) or REJECTED with reasons. A product + day repeated in the file is rejected after its first row.",
  })
  @ApiOkResponse({ type: ImportPreviewDto })
  @ApiBadRequestResponse({ description: "Empty file, missing columns, or more than 1,000 rows." })
  previewImport(@CurrentUser() user: User, @Body() dto: ImportCsvDto): Promise<ImportPreviewDto> {
    return this.prices.previewImport(user, dto.csv);
  }

  @Post("import")
  @ApiOperation({
    summary: "Import the accepted rows of a price CSV",
    description:
      "Re-checks the same CSV and saves only accepted rows as MANUAL prices, creating unknown products and " +
      "replacing prices already logged for those days. Rejected rows are skipped.",
  })
  @ApiCreatedResponse({ type: ImportResultDto })
  @ApiBadRequestResponse({ description: "Empty file, missing columns, too many rows, or no valid rows." })
  importCsv(@CurrentUser() user: User, @Body() dto: ImportCsvDto): Promise<ImportResultDto> {
    return this.prices.importCsv(user, dto.csv);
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
