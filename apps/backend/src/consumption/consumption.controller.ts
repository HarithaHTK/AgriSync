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
import { ConsumptionService } from "./consumption.service.js";
import {
  ConsumptionRowDto,
  CreateConsumptionDto,
  ListConsumptionQueryDto,
  UpdateConsumptionDto,
} from "./dto/consumption.dto.js";

@ApiTags("consumption")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not a buyer or seller." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER")
@Controller("consumption")
export class ConsumptionController {
  constructor(private readonly consumption: ConsumptionService) {}

  @Get()
  @ApiOperation({
    summary: "List your consumption for one period type",
    description:
      "Returns your entered records for the period plus calculated rollups: a WEEKLY row for every " +
      "Mon–Sun week where all 7 days have daily records, and a MONTHLY row for every calendar month " +
      "fully covered by daily records and/or entered weeks inside the month. Entered weekly or monthly " +
      "figures are never split into smaller periods.",
  })
  @ApiOkResponse({ type: [ConsumptionRowDto] })
  @ApiBadRequestResponse({ description: "Invalid period." })
  list(@CurrentUser() user: User, @Query() query: ListConsumptionQueryDto): Promise<ConsumptionRowDto[]> {
    return this.consumption.list(user, query.period);
  }

  @Post()
  @ApiOperation({ summary: "Add consumption for a day, week or month (one record per product)" })
  @ApiCreatedResponse({ type: [ConsumptionRowDto] })
  @ApiBadRequestResponse({ description: "Validation failed, or the period starts in the future." })
  create(@CurrentUser() user: User, @Body() dto: CreateConsumptionDto): Promise<ConsumptionRowDto[]> {
    return this.consumption.create(user, dto);
  }

  @Post("import/preview")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Check a consumption CSV (nothing is saved)",
    description:
      "Columns: period* (daily/weekly/monthly), date* (YYYY-MM-DD), product*, quantity*, unit, unit_price, " +
      "amount_spent (give unit_price or amount_spent). Each row comes back ACCEPTED with notes (e.g. a new " +
      "product will be created, spend calculated) or REJECTED with reasons.",
  })
  @ApiOkResponse({ type: ImportPreviewDto })
  @ApiBadRequestResponse({ description: "Empty file, missing columns, or more than 1,000 rows." })
  previewImport(@CurrentUser() user: User, @Body() dto: ImportCsvDto): Promise<ImportPreviewDto> {
    return this.consumption.previewImport(user, dto.csv);
  }

  @Post("import")
  @ApiOperation({
    summary: "Import the accepted rows of a consumption CSV",
    description: "Re-checks the same CSV and saves only accepted rows, creating unknown products. Rejected rows are skipped.",
  })
  @ApiCreatedResponse({ type: ImportResultDto })
  @ApiBadRequestResponse({ description: "Empty file, missing columns, too many rows, or no valid rows." })
  importCsv(@CurrentUser() user: User, @Body() dto: ImportCsvDto): Promise<ImportResultDto> {
    return this.consumption.importCsv(user, dto.csv);
  }

  @Patch(":id")
  @ApiOperation({
    summary: "Edit one of your entered consumption records",
    description:
      "Change the date, product, quantity, unit or amount spent. The period type (daily / weekly / monthly) " +
      "can't change; calculated rollups update automatically.",
  })
  @ApiOkResponse({ type: ConsumptionRowDto })
  @ApiBadRequestResponse({ description: "Validation failed, or the product isn't yours." })
  @ApiNotFoundResponse({ description: "No such record of yours." })
  update(
    @CurrentUser() user: User,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateConsumptionDto,
  ): Promise<ConsumptionRowDto> {
    return this.consumption.update(user, id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Delete one of your entered consumption records" })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: "No such record of yours." })
  remove(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    return this.consumption.remove(user, id);
  }
}
