import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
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
import { AcceptSupplyRequestDto, RejectSupplyRequestDto, SendSupplyRequestDto, SupplyRequestDto } from "./dto/supply-request.dto.js";
import { SupplyRequestsService } from "./supply-requests.service.js";

@ApiTags("supply requests")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@UseGuards(AuthGuard)
@Controller("supply-requests")
export class SupplyRequestsController {
  constructor(private readonly service: SupplyRequestsService) {}

  // ---- Seller ----

  @Post()
  @Roles("SELLER")
  @ApiOperation({
    summary: "Request to supply part of a feed post",
    description:
      "The buyer reviews it in their Requests tab; nothing is added to their supplies until they accept. Quantity is " +
      "capped at what the post (or portion) still needs.",
  })
  @ApiCreatedResponse({ type: SupplyRequestDto })
  @ApiBadRequestResponse({ description: "Validation failed, the post is closed or gone, or the quantity is more than needed." })
  @ApiConflictResponse({ description: "You already have a pending request for this post (and portion)." })
  @ApiForbiddenResponse({ description: "Signed in, but not a seller." })
  send(@CurrentUser() user: User, @Body() dto: SendSupplyRequestDto): Promise<SupplyRequestDto> {
    return this.service.send(user, dto);
  }

  @Get("mine")
  @Roles("SELLER")
  @ApiOperation({ summary: "Your supply requests", description: "Newest first, with where each one stands." })
  @ApiOkResponse({ type: [SupplyRequestDto] })
  @ApiForbiddenResponse({ description: "Signed in, but not a seller." })
  mine(@CurrentUser() user: User): Promise<SupplyRequestDto[]> {
    return this.service.listMine(user);
  }

  @Post(":id/withdraw")
  @Roles("SELLER")
  @ApiOperation({ summary: "Withdraw one of your pending requests" })
  @ApiOkResponse({ type: SupplyRequestDto })
  @ApiBadRequestResponse({ description: "It isn't pending any more." })
  @ApiNotFoundResponse({ description: "No such request of yours." })
  @ApiForbiddenResponse({ description: "Signed in, but not a seller." })
  withdraw(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<SupplyRequestDto> {
    return this.service.withdraw(user, id);
  }

  // ---- Buyer ----

  @Get()
  @Roles("BUYER")
  @ApiOperation({ summary: "Sellers' requests on your demands", description: "Newest first; decided ones stay listed." })
  @ApiOkResponse({ type: [SupplyRequestDto] })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer." })
  list(@CurrentUser() user: User): Promise<SupplyRequestDto[]> {
    return this.service.listForBuyer(user);
  }

  @Post(":id/accept")
  @Roles("BUYER")
  @ApiOperation({
    summary: "Accept a request",
    description: "Adds it to your supplies as a PENDING supply from that seller, against the demand (and portion).",
  })
  @ApiCreatedResponse({ type: SupplyRequestDto })
  @ApiBadRequestResponse({ description: "It isn't pending any more, or its demand or portion no longer exists." })
  @ApiConflictResponse({ description: "It would go over what's still not arranged; send force: true to accept anyway." })
  @ApiNotFoundResponse({ description: "No such request on your demands." })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer." })
  accept(
    @CurrentUser() user: User,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: AcceptSupplyRequestDto,
  ): Promise<SupplyRequestDto> {
    return this.service.accept(user, id, dto.force ?? false);
  }

  @Post(":id/reject")
  @Roles("BUYER")
  @ApiOperation({ summary: "Reject a request", description: "The seller sees it as rejected, with your reason if you give one." })
  @ApiCreatedResponse({ type: SupplyRequestDto })
  @ApiBadRequestResponse({ description: "It isn't pending any more." })
  @ApiNotFoundResponse({ description: "No such request on your demands." })
  @ApiForbiddenResponse({ description: "Signed in, but not a buyer." })
  reject(
    @CurrentUser() user: User,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: RejectSupplyRequestDto,
  ): Promise<SupplyRequestDto> {
    return this.service.reject(user, id, dto.reason);
  }
}
