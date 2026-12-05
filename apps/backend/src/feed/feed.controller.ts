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
import { FeedPostDto, ListFeedQueryDto, PublishFeedPostDto, PublishOrderPostDto, UpdateFeedPostDto } from "./dto/feed.dto.js";
import { FeedService } from "./feed.service.js";

@ApiTags("feed")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@UseGuards(AuthGuard)
@Controller("feed")
export class FeedController {
  constructor(private readonly service: FeedService) {}

  @Get()
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "The market: buyers' demands and sellers' and suppliers' orders",
    description:
      "Sellers see buyers' demands. Suppliers see sellers' orders that still need suppliers, plus buyers' demands the " +
      "buyer shared with suppliers. Buyers see other buyers' demands, view only. Open posts first, then most recently changed; closed posts (fulfilled or withdrawn) " +
      "stay listed with their full change history. Publishers are shown by name only.",
  })
  @ApiOkResponse({ type: [FeedPostDto] })
  @ApiBadRequestResponse({ description: "Invalid filter." })
  @ApiForbiddenResponse({ description: "Signed in as an admin." })
  list(@CurrentUser() user: User, @Query() query: ListFeedQueryDto): Promise<FeedPostDto[]> {
    return this.service.listFeed(user, query);
  }

  @Get("mine")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({ summary: "Your posts on the market", description: "Newest first; use demandId to match them to your demands." })
  @ApiOkResponse({ type: [FeedPostDto] })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
  mine(@CurrentUser() user: User): Promise<FeedPostDto[]> {
    return this.service.listMine(user);
  }

  @Post()
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "Add one of your demands to the market",
    description:
      "The roles you tick in visibleTo (default buyers and sellers; buyers only view) see what's still needed (quantity minus everything arranged). The post updates as you edit the demand " +
      "and its supplies (pending supplies still count as needed), and closes once suppliers have agreed to or " +
      "delivered the whole quantity.",
  })
  @ApiCreatedResponse({ type: FeedPostDto })
  @ApiBadRequestResponse({ description: "Not one of your demands, or it's already fulfilled." })
  @ApiConflictResponse({ description: "The demand is already on the market." })
  @ApiForbiddenResponse({ description: "Signed in as an admin." })
  publish(@CurrentUser() user: User, @Body() dto: PublishFeedPostDto): Promise<FeedPostDto> {
    return this.service.publish(user, dto.demandId, dto.visibleTo);
  }

  @Post("orders")
  @Roles("SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "Add one of your orders to the market for suppliers",
    description:
      "Suppliers see the quantity no supplier covers yet and can request to supply part of it; accepting a request adds " +
      "it to the order as a piece. The post follows the order's pieces and closes when they cover the whole quantity or " +
      "the order is delivered or cancelled.",
  })
  @ApiCreatedResponse({ type: FeedPostDto })
  @ApiBadRequestResponse({ description: "Not one of your open orders, or nothing is left to assign." })
  @ApiConflictResponse({ description: "The order is already on the market." })
  @ApiForbiddenResponse({ description: "Signed in, but not a seller or supplier." })
  publishOrder(@CurrentUser() user: User, @Body() dto: PublishOrderPostDto): Promise<FeedPostDto> {
    return this.service.publishOrder(user, dto.orderId, dto.visibleTo);
  }

  @Patch(":id")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "Change who sees one of your posts",
    description: "Any mix of buyers, sellers and suppliers, for your demand or order posts. Unticking a role cancels its pending requests on it.",
  })
  @ApiOkResponse({ type: FeedPostDto })
  @ApiBadRequestResponse({ description: "Nothing ticked, or an unknown audience." })
  @ApiNotFoundResponse({ description: "No such post of yours." })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer." })
  update(
    @CurrentUser() user: User,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateFeedPostDto,
  ): Promise<FeedPostDto> {
    return this.service.setAudience(user, id, dto.visibleTo);
  }

  @Delete(":id")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Remove one of your posts from the market",
    description:
      "Nobody sees it any more, history included, and pending requests on it are cancelled. The demand or order stays " +
      "and can be added to the market again.",
  })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: "No such post of yours." })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
  remove(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    return this.service.remove(user, id);
  }
}
