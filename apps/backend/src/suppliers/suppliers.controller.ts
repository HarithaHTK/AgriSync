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
import type { User } from "../generated/prisma/client.js";
import {
  AddSellerAsSupplierDto,
  CreateSupplierDto,
  InvitePreviewDto,
  SellerDetailsDto,
  SupplierDto,
  SupplierInviteDto,
  UpdateSupplierDto,
} from "./dto/supplier.dto.js";
import { SuppliersService } from "./suppliers.service.js";

@ApiTags("suppliers")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not a buyer." })
@ApiExtraModels(SupplierDto, SupplierInviteDto)
@UseGuards(AuthGuard)
@Roles("BUYER")
@Controller("suppliers")
export class SuppliersController {
  constructor(private readonly service: SuppliersService) {}

  @Get()
  @ApiOperation({ summary: "Your suppliers", description: "Sorted by name, with how many supplies you've recorded from each." })
  @ApiOkResponse({ type: [SupplierDto] })
  list(@CurrentUser() user: User): Promise<SupplierDto[]> {
    return this.service.list(user);
  }

  @Post()
  @ApiOperation({
    summary: "Add a supplier",
    description: "With invite: true the response is a SupplierInvite (the link to share plus the supplier); otherwise a Supplier.",
  })
  @ApiCreatedResponse({ schema: { oneOf: [{ $ref: getSchemaPath(SupplierDto) }, { $ref: getSchemaPath(SupplierInviteDto) }] } })
  @ApiBadRequestResponse({ description: "Validation failed." })
  create(@CurrentUser() user: User, @Body() dto: CreateSupplierDto): Promise<SupplierDto | SupplierInviteDto> {
    return this.service.create(user, dto);
  }

  @Post("from-seller")
  @ApiOperation({
    summary: "Add an AgriSync seller to your suppliers",
    description: "Only sellers who've sent you a supply request. Their accepted supplies are linked to the new entry.",
  })
  @ApiCreatedResponse({ type: SupplierDto })
  @ApiNotFoundResponse({ description: "No such seller has sent you a request." })
  @ApiConflictResponse({ description: "Already in your suppliers." })
  addSeller(@CurrentUser() user: User, @Body() dto: AddSellerAsSupplierDto): Promise<SupplierDto> {
    return this.service.addSeller(user, dto.sellerId);
  }

  @Get("sellers/:sellerId")
  @ApiOperation({ summary: "Basic details of a seller who has sent you requests" })
  @ApiOkResponse({ type: SellerDetailsDto })
  @ApiNotFoundResponse({ description: "No such seller has sent you a request." })
  seller(@CurrentUser() user: User, @Param("sellerId", new ParseUUIDPipe()) sellerId: string): Promise<SellerDetailsDto> {
    return this.service.sellerDetails(user, sellerId);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Edit a supplier" })
  @ApiOkResponse({ type: SupplierDto })
  @ApiBadRequestResponse({ description: "Validation failed." })
  @ApiNotFoundResponse({ description: "No such supplier of yours." })
  update(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string, @Body() dto: UpdateSupplierDto): Promise<SupplierDto> {
    return this.service.update(user, id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Remove a supplier", description: "Supplies recorded from them keep the supplier's name." })
  @ApiNoContentResponse({ description: "Removed." })
  @ApiNotFoundResponse({ description: "No such supplier of yours." })
  remove(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    return this.service.remove(user, id);
  }

  @Post(":id/invite")
  @ApiOperation({
    summary: "Get an invite link for a supplier",
    description: "Creates it the first time. When they sign up as a seller with it, they're linked to this supplier entry.",
  })
  @ApiCreatedResponse({ type: SupplierInviteDto })
  @ApiBadRequestResponse({ description: "Already on AgriSync." })
  @ApiNotFoundResponse({ description: "No such supplier of yours." })
  invite(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<SupplierInviteDto> {
    return this.service.invite(user, id);
  }
}

/** Public: the sign-up page looks up an invite link before the supplier has an account. */
@ApiTags("suppliers")
@Controller("supplier-invites")
export class SupplierInvitesController {
  constructor(private readonly service: SuppliersService) {}

  @Get(":token")
  @ApiOperation({ summary: "Look up an invite link", description: "No sign-in needed." })
  @ApiOkResponse({ type: InvitePreviewDto })
  @ApiNotFoundResponse({ description: "Unknown or already used." })
  preview(@Param("token") token: string): Promise<InvitePreviewDto> {
    return this.service.previewInvite(token);
  }
}
