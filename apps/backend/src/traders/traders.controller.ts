import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from "@nestjs/common";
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
import {
  CreateTraderDto,
  LinkTraderDto,
  LookupTraderQuery,
  SearchTradersQuery,
  SellerDetailsDto,
  TraderDto,
  TraderLookupDto,
  TraderMatchDto,
  UpdateTraderDto,
} from "./dto/trader.dto.js";
import { TradersService } from "./traders.service.js";

@ApiTags("traders")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in as an admin." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER", "SUPPLIER")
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

  @Get("search")
  @ApiOperation({
    summary: "Find people to add as traders",
    description:
      "AgriSync buyers, sellers and suppliers (not you, not suspended) whose name or email contains the search, then " +
      "placeholders: people others added as traders who aren't on AgriSync yet. Up to 10 of each. traderId is set " +
      "when they're already in your list.",
  })
  @ApiOkResponse({ type: [TraderMatchDto] })
  @ApiBadRequestResponse({ description: "Search shorter than 2 characters." })
  search(@CurrentUser() user: User, @Query() query: SearchTradersQuery): Promise<TraderMatchDto[]> {
    return this.traders.search(user, query.q);
  }

  @Get("lookup")
  @ApiOperation({
    summary: "Who already has an email",
    description:
      "Check before adding a new trader: an AgriSync user or a placeholder with this exact email, or null. If there " +
      "is one, ask whether it's the same person and add them with POST /api/traders/link; a new trader can't use it.",
  })
  @ApiOkResponse({ type: TraderLookupDto })
  @ApiBadRequestResponse({ description: "Not a valid email." })
  lookup(@CurrentUser() user: User, @Query() query: LookupTraderQuery): Promise<TraderLookupDto> {
    return this.traders.lookup(user, query.email);
  }

  @Get("sellers/:sellerId")
  @ApiOperation({ summary: "Basic details of a seller who has sent you requests", description: "traderId is your trader for them, if any." })
  @ApiOkResponse({ type: SellerDetailsDto })
  @ApiNotFoundResponse({ description: "No such seller has sent you a request." })
  seller(@CurrentUser() user: User, @Param("sellerId", new ParseUUIDPipe()) sellerId: string): Promise<SellerDetailsDto> {
    return this.traders.sellerDetails(user, sellerId);
  }

  @Post("link")
  @ApiOperation({
    summary: "Add an AgriSync user or a placeholder to your traders",
    description: "Send userId or placeholderId from search or lookup. A trader you know only by the same name becomes them.",
  })
  @ApiCreatedResponse({ type: TraderDto })
  @ApiBadRequestResponse({ description: "Neither or both ids, or yourself." })
  @ApiNotFoundResponse({ description: "No such user or placeholder (a placeholder goes once they join AgriSync)." })
  @ApiConflictResponse({ description: "Already in your traders, or another trader of yours has their name." })
  link(@CurrentUser() user: User, @Body() dto: LinkTraderDto): Promise<TraderDto> {
    return this.traders.link(user, dto);
  }

  @Post()
  @ApiOperation({
    summary: "Add a trader who isn't on AgriSync",
    description:
      "Creates a placeholder for their email, shared with anyone else who adds that email. When they sign up with it, " +
      "they're linked automatically. Email is required.",
  })
  @ApiCreatedResponse({ type: TraderDto })
  @ApiBadRequestResponse({ description: "Validation failed, or it's your own email." })
  @ApiConflictResponse({
    description:
      "You already have a trader with this name, or the email is already an AgriSync user's or a placeholder's. The " +
      "body's `match` (TraderMatch) says who: add them with POST /api/traders/link instead.",
  })
  create(@CurrentUser() user: User, @Body() dto: CreateTraderDto): Promise<TraderDto> {
    return this.traders.create(user, dto);
  }

  @Post("import/preview")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Check a traders CSV (nothing is saved)",
    description:
      "Columns: name*, phone, email*, location, notes. Each row comes back ACCEPTED (with notes: linked to an " +
      "AgriSync user or a placeholder by email, or added as a new placeholder) or REJECTED (with reasons, e.g. you already have a trader with that name).",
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
  @ApiBadRequestResponse({
    description: "Validation failed, a name used by suppliers' pieces can't be renamed, or a linked trader's email can't change.",
  })
  @ApiNotFoundResponse({ description: "No such trader of yours." })
  @ApiConflictResponse({ description: "You already have a trader with this name, or the new email is someone's already." })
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
