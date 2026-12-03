import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from "@nestjs/common";
import {
  ApiBadRequestResponse,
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
import { CreateOrderPieceDto, OrderDto, UpdateOrderDto, UpdateOrderPieceDto } from "./dto/order.dto.js";
import { OrdersService } from "./orders.service.js";

@ApiTags("orders")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER", "SUPPLIER")
@Controller("orders")
export class OrdersController {
  constructor(private readonly service: OrdersService) {}

  @Get()
  @ApiOperation({
    summary: "Your orders",
    description: "Supply requests buyers accepted, newest first. Sellers and suppliers dealing directly with buyers both have orders, and both can split them into supplier pieces.",
  })
  @ApiOkResponse({ type: [OrderDto] })
  list(@CurrentUser() user: User): Promise<OrderDto[]> {
    return this.service.list(user);
  }

  @Get(":id")
  @ApiOperation({ summary: "One of your orders, with its supplier pieces" })
  @ApiOkResponse({ type: OrderDto })
  @ApiNotFoundResponse({ description: "No such order of yours." })
  get(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<OrderDto> {
    return this.service.get(user, id);
  }

  @Patch(":id")
  @ApiOperation({
    summary: "Change an order's status or notes",
    description: "DELIVERED also marks the buyer's supply SUPPLIED. Delivered and cancelled orders can't change status.",
  })
  @ApiOkResponse({ type: OrderDto })
  @ApiBadRequestResponse({ description: "Validation failed, the order is closed, or the buyer cancelled or removed the supply." })
  @ApiNotFoundResponse({ description: "No such order of yours." })
  update(
    @CurrentUser() user: User,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateOrderDto,
  ): Promise<OrderDto> {
    return this.service.update(user, id, dto);
  }

  @Post(":id/pieces")
  @Roles("SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "Add a supplier piece",
    description: "Pieces that aren't cancelled can add up to the order quantity. Returns the updated order.",
  })
  @ApiCreatedResponse({ type: OrderDto })
  @ApiBadRequestResponse({ description: "Validation failed, too much quantity, or the order can't change." })
  @ApiNotFoundResponse({ description: "No such order of yours." })
  addPiece(
    @CurrentUser() user: User,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: CreateOrderPieceDto,
  ): Promise<OrderDto> {
    return this.service.addPiece(user, id, dto);
  }

  @Patch(":id/pieces/:pieceId")
  @Roles("SELLER", "SUPPLIER")
  @ApiOperation({ summary: "Edit a piece or change its status", description: "Returns the updated order." })
  @ApiOkResponse({ type: OrderDto })
  @ApiBadRequestResponse({ description: "Validation failed, too much quantity, or the order can't change." })
  @ApiNotFoundResponse({ description: "No such order or piece." })
  updatePiece(
    @CurrentUser() user: User,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("pieceId", new ParseUUIDPipe()) pieceId: string,
    @Body() dto: UpdateOrderPieceDto,
  ): Promise<OrderDto> {
    return this.service.updatePiece(user, id, pieceId, dto);
  }

  @Delete(":id/pieces/:pieceId")
  @Roles("SELLER", "SUPPLIER")
  @ApiOperation({ summary: "Remove a piece", description: "Returns the updated order." })
  @ApiOkResponse({ type: OrderDto })
  @ApiBadRequestResponse({ description: "The order can't change." })
  @ApiNotFoundResponse({ description: "No such order or piece." })
  removePiece(
    @CurrentUser() user: User,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("pieceId", new ParseUUIDPipe()) pieceId: string,
  ): Promise<OrderDto> {
    return this.service.removePiece(user, id, pieceId);
  }
}
