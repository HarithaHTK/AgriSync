import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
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
  CreateTradeRequestDto,
  LinkRequestDto,
  ListTradeRequestsQueryDto,
  ReceivedTradeRequestDto,
  RejectTradeRequestDto,
  TradeRequestDto,
  UpdateTradeRequestDto,
} from "./dto/trade-request.dto.js";
import { TradeRequestsService } from "./trade-requests.service.js";

@ApiTags("trade-requests")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in as an admin." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER", "SUPPLIER")
@Controller("trade-requests")
export class TradeRequestsController {
  constructor(private readonly service: TradeRequestsService) {}

  @Get()
  @ApiOperation({ summary: "Your off-market requests", description: "Selling (SELL) and buying (BUY) requests with your traders, newest first." })
  @ApiOkResponse({ type: [TradeRequestDto] })
  list(@CurrentUser() user: User, @Query() query: ListTradeRequestsQueryDto): Promise<TradeRequestDto[]> {
    return this.service.list(user, query);
  }

  @Get("received")
  @ApiOperation({
    summary: "Manual requests sent to you",
    description:
      "Requests other AgriSync users added with you as their trader, newest first. side is from your point of view: " +
      "BUYING when they offer to sell to you, SELLING when they ask to buy from you. Accept or reject pending ones.",
  })
  @ApiOkResponse({ type: [ReceivedTradeRequestDto] })
  received(@CurrentUser() user: User): Promise<ReceivedTradeRequestDto[]> {
    return this.service.listReceived(user);
  }

  @Post("received/:id/accept")
  @ApiOperation({
    summary: "Accept a manual request sent to you",
    description: "It continues as when the sender records an agreement (their order, supply, piece or incoming stock).",
  })
  @ApiCreatedResponse({ type: ReceivedTradeRequestDto })
  @ApiBadRequestResponse({ description: "The sender's order can't take it any more." })
  @ApiNotFoundResponse({ description: "No such request sent to you." })
  @ApiConflictResponse({ description: "Already decided." })
  acceptReceived(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string): Promise<ReceivedTradeRequestDto> {
    return this.service.acceptReceived(user, id);
  }

  @Post("received/:id/reject")
  @ApiOperation({ summary: "Reject a manual request sent to you", description: "The sender sees it declined, with your reason if you give one." })
  @ApiCreatedResponse({ type: ReceivedTradeRequestDto })
  @ApiNotFoundResponse({ description: "No such request sent to you." })
  @ApiConflictResponse({ description: "Already decided." })
  rejectReceived(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string, @Body() dto: RejectTradeRequestDto): Promise<ReceivedTradeRequestDto> {
    return this.service.rejectReceived(user, id, dto.reason ?? null);
  }

  @Post()
  @ApiOperation({ summary: "Add an off-market request", description: "With one of your traders. It stays pending until you record their answer." })
  @ApiCreatedResponse({ type: TradeRequestDto })
  @ApiBadRequestResponse({ description: "Validation failed, not your trader, or the order can't take it." })
  create(@CurrentUser() user: User, @Body() dto: CreateTradeRequestDto): Promise<TradeRequestDto> {
    return this.service.create(user, dto);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Edit a pending off-market request" })
  @ApiOkResponse({ type: TradeRequestDto })
  @ApiBadRequestResponse({ description: "Validation failed, or it's no longer pending." })
  @ApiNotFoundResponse({ description: "Request not found." })
  update(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateTradeRequestDto): Promise<TradeRequestDto> {
    return this.service.update(user, id, dto);
  }

  @Post(":id/accept")
  @ApiOperation({
    summary: "Record that the trader agreed",
    description:
      "SELL: an off-market order is created for them. BUY for an order: a confirmed piece from them is added to it. " +
      "BUY for your stock: it shows under My stocks → Incoming until you receive it.",
  })
  @ApiCreatedResponse({ type: TradeRequestDto })
  @ApiBadRequestResponse({ description: "The order can't take it any more, or the trader is on AgriSync and answers it themselves." })
  @ApiNotFoundResponse({ description: "Request not found." })
  @ApiConflictResponse({ description: "Already decided." })
  accept(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string): Promise<TradeRequestDto> {
    return this.service.accept(user, id);
  }

  @Post(":id/link")
  @ApiOperation({
    summary: "Link an accepted purchase for stock to an order or stock demand",
    description:
      "For goods not received yet. To an order: it becomes a confirmed supplier piece of it. To a stock demand: it becomes " +
      "a pending supply on it. Received goods: assign their batch from stock instead.",
  })
  @ApiCreatedResponse({ type: TradeRequestDto })
  @ApiBadRequestResponse({ description: "Not an accepted purchase for stock, already received, or the order or demand can't take it." })
  @ApiNotFoundResponse({ description: "Request not found." })
  link(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string, @Body() dto: LinkRequestDto): Promise<TradeRequestDto> {
    return this.service.link(user, id, dto);
  }

  @Post(":id/reject")
  @ApiOperation({ summary: "Record that the trader declined" })
  @ApiCreatedResponse({ type: TradeRequestDto })
  @ApiNotFoundResponse({ description: "Request not found." })
  @ApiConflictResponse({ description: "Already decided." })
  reject(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string, @Body() dto: RejectTradeRequestDto): Promise<TradeRequestDto> {
    return this.service.close(user, id, "REJECTED", dto.reason ?? null);
  }

  @Post(":id/withdraw")
  @ApiOperation({ summary: "Withdraw a pending off-market request" })
  @ApiCreatedResponse({ type: TradeRequestDto })
  @ApiNotFoundResponse({ description: "Request not found." })
  @ApiConflictResponse({ description: "Already decided." })
  withdraw(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string): Promise<TradeRequestDto> {
    return this.service.close(user, id, "WITHDRAWN");
  }
}
