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
import {
  AcceptLandRequestDto,
  CreateFarmLandDto,
  FarmLandDto,
  LandRequestDto,
  RejectLandRequestDto,
  SendLandRequestDto,
  UpdateFarmLandDto,
} from "./dto/farm-land.dto.js";
import { FarmLandsService } from "./farm-lands.service.js";

@ApiTags("farm lands")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@UseGuards(AuthGuard)
@Controller("farm-lands")
export class FarmLandsController {
  constructor(private readonly service: FarmLandsService) {}

  @Get()
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "Land for crops on the market",
    description: "Empty land farmers listed for your role, still available, soonest free first. Request a crop on it with POST /land-requests.",
  })
  @ApiOkResponse({ type: [FarmLandDto] })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
  list(@CurrentUser() user: User): Promise<FarmLandDto[]> {
    return this.service.listMarket(user);
  }

  @Get("mine")
  @Roles("SUPPLIER")
  @ApiOperation({ summary: "Your land", description: "With pending requests and the crops planned on it from accepted requests." })
  @ApiOkResponse({ type: [FarmLandDto] })
  @ApiForbiddenResponse({ description: "Signed in, but not a supplier." })
  mine(@CurrentUser() user: User): Promise<FarmLandDto[]> {
    return this.service.listMine(user);
  }

  @Post()
  @Roles("SUPPLIER")
  @ApiOperation({ summary: "List empty land", description: "Saved as a draft under My produce; put it on the market with PATCH status OPEN." })
  @ApiCreatedResponse({ type: FarmLandDto })
  @ApiBadRequestResponse({ description: "Validation failed." })
  @ApiForbiddenResponse({ description: "Signed in, but not a supplier." })
  create(@CurrentUser() user: User, @Body() dto: CreateFarmLandDto): Promise<FarmLandDto> {
    return this.service.create(user, dto);
  }

  @Patch(":id")
  @Roles("SUPPLIER")
  @ApiOperation({
    summary: "Change your land, or put it on or off the market",
    description: "status OPEN puts it on the market for visibleTo; CLOSED takes it off and cancels its pending requests. Accepted crops stay.",
  })
  @ApiOkResponse({ type: FarmLandDto })
  @ApiBadRequestResponse({ description: "Validation failed." })
  @ApiNotFoundResponse({ description: "Not your land." })
  @ApiForbiddenResponse({ description: "Signed in, but not a supplier." })
  update(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateFarmLandDto): Promise<FarmLandDto> {
    return this.service.update(user, id, dto);
  }

  @Delete(":id")
  @Roles("SUPPLIER")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Delete your land", description: "Only while no one has requested it; otherwise take it off the market." })
  @ApiNoContentResponse({ description: "Deleted." })
  @ApiBadRequestResponse({ description: "Someone has requested it." })
  @ApiNotFoundResponse({ description: "Not your land." })
  @ApiForbiddenResponse({ description: "Signed in, but not a supplier." })
  remove(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string): Promise<void> {
    return this.service.remove(user, id);
  }
}

@ApiTags("farm lands")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@UseGuards(AuthGuard)
@Controller("land-requests")
export class LandRequestsController {
  constructor(private readonly service: FarmLandsService) {}

  // ---- Requester ----

  @Post()
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "Ask a farmer to grow a crop on their land",
    description:
      "Buyers: for one of your demands (and portion), up to what it still needs. Sellers and suppliers: for one of your open " +
      "orders, a stock demand, or your own stock. When the farmer accepts, the crop is planned on the land and you have an " +
      "accepted pre-harvest deal (see /offer-requests/mine).",
  })
  @ApiCreatedResponse({ type: LandRequestDto })
  @ApiBadRequestResponse({ description: "Validation failed, the land is off the market, or the demand or order doesn't fit." })
  @ApiConflictResponse({ description: "You already have a pending request for this crop on this land." })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
  send(@CurrentUser() user: User, @Body() dto: SendLandRequestDto): Promise<LandRequestDto> {
    return this.service.send(user, dto);
  }

  @Get("mine")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({ summary: "Requests you sent for land", description: "Newest first, with where each one stands." })
  @ApiOkResponse({ type: [LandRequestDto] })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
  mine(@CurrentUser() user: User): Promise<LandRequestDto[]> {
    return this.service.listSent(user);
  }

  @Post(":id/withdraw")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({ summary: "Withdraw one of your pending requests for land" })
  @ApiCreatedResponse({ type: LandRequestDto })
  @ApiBadRequestResponse({ description: "It isn't pending any more." })
  @ApiNotFoundResponse({ description: "No such request of yours." })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
  withdraw(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string): Promise<LandRequestDto> {
    return this.service.withdraw(user, id);
  }

  // ---- Farmer ----

  @Get()
  @Roles("SUPPLIER")
  @ApiOperation({ summary: "Requests for your land", description: "Newest first; decided ones stay listed." })
  @ApiOkResponse({ type: [LandRequestDto] })
  @ApiForbiddenResponse({ description: "Signed in, but not a supplier." })
  list(@CurrentUser() user: User): Promise<LandRequestDto[]> {
    return this.service.listReceived(user);
  }

  @Post(":id/accept")
  @Roles("SUPPLIER")
  @ApiOperation({
    summary: "Accept a request for your land",
    description:
      "Plans the crop on the land (a produce plan under My produce) and makes the deal: an offer of it for the requested " +
      "quantity with the request accepted on it, which adds the requester's supply and your order (or a piece on their order). " +
      "From then on it's like any crop sold before harvest. The land stays on the market.",
  })
  @ApiCreatedResponse({ type: LandRequestDto })
  @ApiBadRequestResponse({ description: "Validation failed, it isn't pending, the land is off the market, or the dates don't fit." })
  @ApiNotFoundResponse({ description: "No such request for your land." })
  @ApiForbiddenResponse({ description: "Signed in, but not a supplier." })
  accept(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string, @Body() dto: AcceptLandRequestDto): Promise<LandRequestDto> {
    return this.service.accept(user, id, dto);
  }

  @Post(":id/reject")
  @Roles("SUPPLIER")
  @ApiOperation({ summary: "Reject a request for your land" })
  @ApiCreatedResponse({ type: LandRequestDto })
  @ApiBadRequestResponse({ description: "It isn't pending any more." })
  @ApiNotFoundResponse({ description: "No such request for your land." })
  @ApiForbiddenResponse({ description: "Signed in, but not a supplier." })
  reject(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string, @Body() dto: RejectLandRequestDto): Promise<LandRequestDto> {
    return this.service.reject(user, id, dto.reason);
  }
}
