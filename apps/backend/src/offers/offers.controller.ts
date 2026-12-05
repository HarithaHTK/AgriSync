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
import {
  CreateProduceOfferDto,
  ListProduceOffersQueryDto,
  OfferRequestDto,
  ProduceOfferDto,
  RejectOfferRequestDto,
  SendOfferRequestDto,
  UpdateProduceOfferDto,
  LinkOfferRequestDto,
  RetargetOfferRequestDto,
} from "./dto/offer.dto.js";
import { OffersService } from "./offers.service.js";

@ApiTags("produce offers")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@UseGuards(AuthGuard)
@Controller("offers")
export class OffersController {
  constructor(private readonly service: OffersService) {}

  @Get()
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "The produce market",
    description:
      "Buyers, sellers and suppliers see and can request sellers' and suppliers' produce offers. Never your own. Open offers " +
      "first, then most recently changed. Posters are shown by name only.",
  })
  @ApiOkResponse({ type: [ProduceOfferDto] })
  @ApiBadRequestResponse({ description: "Invalid filter." })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer or seller." })
  list(@CurrentUser() user: User, @Query() query: ListProduceOffersQueryDto): Promise<ProduceOfferDto[]> {
    return this.service.listMarket(user, query);
  }

  @Get("mine")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({ summary: "Your produce offers", description: "Open first, newest first, each with every request on it." })
  @ApiOkResponse({ type: [ProduceOfferDto] })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
  mine(@CurrentUser() user: User): Promise<ProduceOfferDto[]> {
    return this.service.listMine(user);
  }

  @Post()
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "Save produce you have to My produce",
    description:
      "It's saved as a DRAFT, off the market; PATCH it with status OPEN to add it to the market. Once on the market, " +
      "buyers, sellers and suppliers request part of it and you accept or reject each request. Pass fromRequestId " +
      "to list stock you bought for yourself (an accepted stock request).",
  })
  @ApiCreatedResponse({ type: ProduceOfferDto })
  @ApiBadRequestResponse({ description: "Validation failed, or fromRequestId isn't an accepted, unlisted stock purchase of yours." })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
  create(@CurrentUser() user: User, @Body() dto: CreateProduceOfferDto): Promise<ProduceOfferDto> {
    return this.service.create(user, dto);
  }

  @Patch(":id")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "Change, close or reopen one of your offers",
    description: "Quantity can't go below what's taken. Closing it cancels pending requests.",
  })
  @ApiOkResponse({ type: ProduceOfferDto })
  @ApiBadRequestResponse({ description: "Validation failed, or the change conflicts with requests already accepted." })
  @ApiNotFoundResponse({ description: "No such offer of yours." })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
  update(
    @CurrentUser() user: User,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateProduceOfferDto,
  ): Promise<ProduceOfferDto> {
    return this.service.update(user, id, dto);
  }

  @Delete(":id")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Delete one of your offers",
    description: "Only when you haven't accepted any request on it (close it otherwise). Pending requests are cancelled.",
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ description: "You've accepted requests on it." })
  @ApiNotFoundResponse({ description: "No such offer of yours." })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
  remove(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    return this.service.remove(user, id);
  }

  @Delete(":id/market")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Remove one of your offers from the market",
    description:
      "It goes back to a draft in My produce. Pending requests are cancelled; accepted deals stay. Add it to the market " +
      "again with PATCH status OPEN.",
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ description: "It isn't on the market." })
  @ApiNotFoundResponse({ description: "No such offer of yours." })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
  removeFromMarket(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    return this.service.removeFromMarket(user, id);
  }
}

@ApiTags("produce offers")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@UseGuards(AuthGuard)
@Controller("offer-requests")
export class OfferRequestsController {
  constructor(private readonly service: OffersService) {}

  // ---- Requester (buyer, seller or supplier) ----

  @Post()
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "Request part of a produce offer",
    description:
      "Buyers: against one of your demands (and portion), in the offer's unit, up to what the demand still needs. " +
      "Sellers and suppliers: other sellers' and suppliers' offers, against one of your open orders (up to what no piece covers yet), " +
      "or with no orderId to buy for your own stock (up to what the offer has available). The poster accepts or rejects it.",
  })
  @ApiCreatedResponse({ type: OfferRequestDto })
  @ApiBadRequestResponse({ description: "Validation failed, the offer is closed, the units differ, or the quantity is too much." })
  @ApiConflictResponse({ description: "You already have a pending request on this offer for that demand, order or your stock." })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
  send(@CurrentUser() user: User, @Body() dto: SendOfferRequestDto): Promise<OfferRequestDto> {
    return this.service.send(user, dto);
  }

  @Get("mine")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({ summary: "Requests you sent on offers", description: "Newest first, with where each one stands." })
  @ApiOkResponse({ type: [OfferRequestDto] })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
  mine(@CurrentUser() user: User): Promise<OfferRequestDto[]> {
    return this.service.listSent(user);
  }

  @Post(":id/withdraw")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({ summary: "Withdraw one of your pending requests" })
  @ApiCreatedResponse({ type: OfferRequestDto })
  @ApiBadRequestResponse({ description: "It isn't pending any more." })
  @ApiNotFoundResponse({ description: "No such request of yours." })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
  withdraw(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<OfferRequestDto> {
    return this.service.withdraw(user, id);
  }

  @Patch(":id/target")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "Change what a pending request is for",
    description: "Sellers: one of your orders, one of your stock demands, or your stock. Buyers: another of your demands. Re-checked like a new request.",
  })
  @ApiOkResponse({ type: OfferRequestDto })
  @ApiBadRequestResponse({ description: "Not pending, or the order or demand can't take it." })
  @ApiNotFoundResponse({ description: "No such request of yours." })
  retarget(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string, @Body() dto: RetargetOfferRequestDto): Promise<OfferRequestDto> {
    return this.service.retarget(user, id, dto);
  }

  @Post(":id/link")
  @Roles("SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "Link an accepted purchase for stock to an order or stock demand",
    description:
      "For goods not received yet. To an order: it becomes a confirmed supplier piece of it. To a stock demand: a pending " +
      "supply on it. Received goods: assign their batch from stock instead.",
  })
  @ApiCreatedResponse({ type: OfferRequestDto })
  @ApiBadRequestResponse({ description: "Not an accepted purchase for stock, already received, or the order or demand can't take it." })
  @ApiNotFoundResponse({ description: "No such request of yours." })
  link(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string, @Body() dto: LinkOfferRequestDto): Promise<OfferRequestDto> {
    return this.service.link(user, id, dto);
  }

  // ---- Poster (buyer, seller or supplier) ----

  @Get()
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({ summary: "Requests on your offers", description: "Newest first; decided ones stay listed." })
  @ApiOkResponse({ type: [OfferRequestDto] })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
  list(@CurrentUser() user: User): Promise<OfferRequestDto[]> {
    return this.service.listReceived(user);
  }

  @Post(":id/accept")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "Accept a request on your offer",
    description:
      "Takes the quantity from the offer. A buyer's request adds a PENDING supply to their demand and gives you an " +
      "order to fill; a seller's request adds a confirmed piece from you to their order, or (stock requests) is simply " +
      "theirs to list as their own stock. The offer closes when nothing is left.",
  })
  @ApiCreatedResponse({ type: OfferRequestDto })
  @ApiBadRequestResponse({ description: "It isn't pending, the offer is closed or doesn't have that much left, or the demand or order is gone." })
  @ApiNotFoundResponse({ description: "No such request on your offers." })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
  accept(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<OfferRequestDto> {
    return this.service.accept(user, id);
  }

  @Post(":id/reject")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({ summary: "Reject a request on your offer", description: "The requester sees it as rejected, with your reason if you give one." })
  @ApiCreatedResponse({ type: OfferRequestDto })
  @ApiBadRequestResponse({ description: "It isn't pending any more." })
  @ApiNotFoundResponse({ description: "No such request on your offers." })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
  reject(
    @CurrentUser() user: User,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: RejectOfferRequestDto,
  ): Promise<OfferRequestDto> {
    return this.service.reject(user, id, dto.reason);
  }
}
