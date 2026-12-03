import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, UseGuards } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from "@nestjs/swagger";
import { AuthGuard, CurrentUser, Roles } from "../auth/auth.guard.js";
import { SESSION_COOKIE } from "../auth/auth.service.js";
import { ImportCsvDto, ImportPreviewDto, ImportResultDto } from "../common/import.js";
import type { User } from "../generated/prisma/client.js";
import {
  AddUserAsTraderDto,
  CreateTraderDto,
  InvitePreviewDto,
  TraderDetailsDto,
  TraderDto,
  TraderInviteDto,
  UpdateTraderDto,
} from "./dto/trader.dto.js";
import { TradersService } from "./traders.service.js";

@ApiTags("traders")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in as an admin." })
@ApiExtraModels(TraderDto, TraderInviteDto)
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER", "SUPPLIER")
@Controller("traders")
export class TradersController {
  constructor(private readonly service: TradersService) {}

  @Get()
  @ApiOperation({
    summary: "Your traders",
    description: "Entries you saved plus every AgriSync user you've dealt with, sorted by name. `tab` says where each one shows.",
  })
  @ApiOkResponse({ type: [TraderDto] })
  list(@CurrentUser() user: User): Promise<TraderDto[]> {
    return this.service.list(user);
  }

  @Post()
  @ApiOperation({
    summary: "Add a trader",
    description:
      "The email links them to their AgriSync account, or records them as not on AgriSync yet. With invite: true (and " +
      "they aren't on AgriSync) the response is a TraderInvite; otherwise a Trader.",
  })
  @ApiCreatedResponse({ schema: { oneOf: [{ $ref: getSchemaPath(TraderDto) }, { $ref: getSchemaPath(TraderInviteDto) }] } })
  @ApiBadRequestResponse({ description: "Validation failed, or the email is yours or an admin's." })
  @ApiConflictResponse({ description: "Already in your traders." })
  create(@CurrentUser() user: User, @Body() dto: CreateTraderDto): Promise<TraderDto | TraderInviteDto> {
    return this.service.create(user, dto);
  }

  @Post("import/preview")
  @ApiOperation({ summary: "Check a traders CSV without saving", description: "Columns: name,email,phone,location,products,notes." })
  @ApiOkResponse({ type: ImportPreviewDto })
  @HttpCode(HttpStatus.OK)
  previewImport(@CurrentUser() user: User, @Body() dto: ImportCsvDto): Promise<ImportPreviewDto> {
    return this.service.previewImport(user, dto.csv);
  }

  @Post("import")
  @ApiOperation({ summary: "Import the accepted rows of a traders CSV" })
  @ApiCreatedResponse({ type: ImportResultDto })
  importCsv(@CurrentUser() user: User, @Body() dto: ImportCsvDto): Promise<ImportResultDto> {
    return this.service.importCsv(user, dto.csv);
  }

  @Post("from-user")
  @ApiOperation({ summary: "Save an AgriSync user you've dealt with to your traders" })
  @ApiCreatedResponse({ type: TraderDto })
  @ApiNotFoundResponse({ description: "You haven't dealt with this user." })
  @ApiConflictResponse({ description: "Already in your traders." })
  addUser(@CurrentUser() user: User, @Body() dto: AddUserAsTraderDto): Promise<TraderDto> {
    return this.service.addUser(user, dto.userId);
  }

  @Get("users/:userId")
  @ApiOperation({ summary: "Basic details of an AgriSync user you've dealt with" })
  @ApiOkResponse({ type: TraderDetailsDto })
  @ApiNotFoundResponse({ description: "You haven't dealt with this user." })
  details(@CurrentUser() user: User, @Param("userId", new ParseUUIDPipe()) userId: string): Promise<TraderDetailsDto> {
    return this.service.details(user, userId);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Edit a saved trader", description: "Changing the email relinks the entry to that email's trader." })
  @ApiOkResponse({ type: TraderDto })
  @ApiBadRequestResponse({ description: "Validation failed." })
  @ApiNotFoundResponse({ description: "No such entry of yours." })
  update(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string, @Body() dto: UpdateTraderDto): Promise<TraderDto> {
    return this.service.update(user, id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Remove a saved trader", description: "Records with them keep the trader's name." })
  @ApiNoContentResponse({ description: "Removed." })
  @ApiNotFoundResponse({ description: "No such entry of yours." })
  remove(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    return this.service.remove(user, id);
  }

  @Post(":id/invite")
  @ApiOperation({
    summary: "Get an invite link for a trader not on AgriSync",
    description: "Creates it the first time. When they sign up with it, their account is linked to this entry.",
  })
  @ApiCreatedResponse({ type: TraderInviteDto })
  @ApiBadRequestResponse({ description: "Already on AgriSync, or no email saved." })
  @ApiNotFoundResponse({ description: "No such entry of yours." })
  invite(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<TraderInviteDto> {
    return this.service.invite(user, id);
  }
}

/** Public: the sign-up page looks up an invite link before the trader has an account. */
@ApiTags("traders")
@Controller("trader-invites")
export class TraderInvitesController {
  constructor(private readonly service: TradersService) {}

  @Get(":token")
  @ApiOperation({ summary: "Look up an invite link", description: "No sign-in needed." })
  @ApiOkResponse({ type: InvitePreviewDto })
  @ApiNotFoundResponse({ description: "Unknown or already used." })
  preview(@Param("token") token: string): Promise<InvitePreviewDto> {
    return this.service.previewInvite(token);
  }
}
