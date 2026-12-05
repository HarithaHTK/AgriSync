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
import { ImportCsvDto, ImportPreviewDto, ImportResultDto } from "../common/import.js";
import { CreateTraderDto, TraderDto, UpdateTraderDto } from "./dto/trader.dto.js";
import { TradersService } from "./traders.service.js";

@ApiTags("traders")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not a seller or supplier." })
@UseGuards(AuthGuard)
@Roles("SELLER", "SUPPLIER")
@Controller("traders")
export class TradersController {
  constructor(private readonly traders: TradersService) {}

  @Get()
  @ApiOperation({
    summary: "Your traders",
    description:
      "Everyone you buy stock from or sell stock to, with deals and amounts each way. AgriSync users you dealt with " +
      "(stock purchases, suppliers' pieces, orders, sales from your offers) are added automatically; suppliers' pieces " +
      "entered by name match a trader by name. Most recent deal first.",
  })
  @ApiOkResponse({ type: [TraderDto] })
  list(@CurrentUser() user: User): Promise<TraderDto[]> {
    return this.traders.list(user);
  }

  @Post()
  @ApiOperation({ summary: "Add a trader" })
  @ApiCreatedResponse({ type: TraderDto })
  @ApiBadRequestResponse({ description: "Validation failed." })
  @ApiConflictResponse({ description: "You already have a trader with this name." })
  create(@CurrentUser() user: User, @Body() dto: CreateTraderDto): Promise<TraderDto> {
    return this.traders.create(user, dto);
  }

  @Post("import/preview")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Check a traders CSV (nothing is saved)",
    description:
      "Columns: name*, phone, email, location, notes. Each row comes back ACCEPTED (with notes, e.g. linked to an " +
      "AgriSync user by email) or REJECTED (with reasons, e.g. you already have a trader with that name).",
  })
  @ApiOkResponse({ type: ImportPreviewDto })
  @ApiBadRequestResponse({ description: "Empty file, missing columns, or more than 1,000 rows." })
  previewImport(@CurrentUser() user: User, @Body() dto: ImportCsvDto): Promise<ImportPreviewDto> {
    return this.traders.previewImport(user, dto.csv);
  }

  @Post("import")
  @ApiOperation({ summary: "Import the accepted rows of a traders CSV", description: "Re-checks the same CSV and saves only accepted rows." })
  @ApiCreatedResponse({ type: ImportResultDto })
  @ApiBadRequestResponse({ description: "Empty file, missing columns, too many rows, or no valid rows." })
  importCsv(@CurrentUser() user: User, @Body() dto: ImportCsvDto): Promise<ImportResultDto> {
    return this.traders.importCsv(user, dto.csv);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Edit a trader's details" })
  @ApiOkResponse({ type: TraderDto })
  @ApiBadRequestResponse({ description: "Validation failed, or a name used by suppliers' pieces can't be renamed." })
  @ApiNotFoundResponse({ description: "No such trader of yours." })
  @ApiConflictResponse({ description: "You already have a trader with this name." })
  update(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string, @Body() dto: UpdateTraderDto): Promise<TraderDto> {
    return this.traders.update(user, id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Remove a trader", description: "Only traders you have no deals with; ones you traded with stay." })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ description: "You have deals with this trader." })
  @ApiNotFoundResponse({ description: "No such trader of yours." })
  remove(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    return this.traders.remove(user, id);
  }
}
