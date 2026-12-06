import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from "@nestjs/common";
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
import { CreateManualOrderDto, CreateOrderPieceDto, OrderDto, UpdateOrderDto, UpdateOrderPieceDto } from "./dto/order.dto.js";
import { AssignOrderStockDto, OrderStockPlanDto } from "../stock/dto/stock.dto.js";
import { SellerStockService } from "../stock/seller-stock.service.js";
import { OrdersService } from "./orders.service.js";

@ApiTags("orders")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER", "SUPPLIER")
@Controller("orders")
export class OrdersController {
  constructor(
    private readonly service: OrdersService,
    private readonly stock: SellerStockService,
  ) {}

  @Get()
  @ApiOperation({
    summary: "Your orders",
    description: "Supply requests buyers accepted, newest first. Sellers and suppliers dealing directly with buyers both have orders, and both can split them into supplier pieces.",
  })
  @ApiOkResponse({ type: [OrderDto] })
  list(@CurrentUser() user: User): Promise<OrderDto[]> {
    return this.service.list(user);
  }

  @Post()
  @Roles("SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "Add an off-market order",
    description:
      "An order you agreed outside the market with one of your traders. It works like a market order: fill it from your " +
      "stock, supplier pieces or the suppliers' market, then mark it delivered (nothing changes in anyone else's records).",
  })
  @ApiCreatedResponse({ type: OrderDto })
  @ApiBadRequestResponse({ description: "Validation failed, or not one of your traders." })
  create(@CurrentUser() user: User, @Body() dto: CreateManualOrderDto): Promise<OrderDto> {
    return this.service.create(user, dto);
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

  // ---- Stock from the seller's own lots ----

  @Post(":id/stock/preview")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "Check which of your lots would cover (part of) an order",
    description:
      "Lots of the order's product and unit that are inspected and within best-before on the order's day. Without " +
      "lotIds: first-expiry-first-out (FEFO), then first-in-first-out. With lotIds: those lots, in that order. Changes nothing.",
  })
  @ApiCreatedResponse({ type: OrderStockPlanDto })
  @ApiBadRequestResponse({ description: "Validation failed, or a chosen lot can't be used." })
  @ApiNotFoundResponse({ description: "No such order of yours." })
  previewStock(
    @CurrentUser() user: User,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: AssignOrderStockDto,
  ): Promise<OrderStockPlanDto> {
    return this.stock.previewForOrder(user, id, dto);
  }

  @Post(":id/stock")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "Assign stock from your lots to an order",
    description:
      "Same plan as the preview, recomputed now. The stock leaves its lots and shows as outgoing in My stocks until the " +
      "order is delivered (then released). Counts toward the order like a piece.",
  })
  @ApiCreatedResponse({ type: OrderStockPlanDto })
  @ApiBadRequestResponse({ description: "Validation failed, more than the order still needs, no usable stock, or the order can't change." })
  @ApiNotFoundResponse({ description: "No such order of yours." })
  @ApiConflictResponse({ description: "Stock covers only part of it, or stock changed meanwhile." })
  assignStock(
    @CurrentUser() user: User,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: AssignOrderStockDto,
  ): Promise<OrderStockPlanDto> {
    return this.stock.assignToOrder(user, id, dto);
  }

  @Post(":id/stock/:allocationId/cancel")
  @Roles("BUYER", "SELLER", "SUPPLIER")
  @ApiOperation({ summary: "Take assigned stock back into your lots", description: "Only while the order isn't delivered or cancelled. Returns the updated order." })
  @ApiCreatedResponse({ type: OrderDto })
  @ApiBadRequestResponse({ description: "The order is delivered or cancelled." })
  @ApiNotFoundResponse({ description: "No such order or assigned stock." })
  @ApiConflictResponse({ description: "Already taken back." })
  async cancelStock(
    @CurrentUser() user: User,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("allocationId", new ParseUUIDPipe()) allocationId: string,
  ): Promise<OrderDto> {
    await this.stock.cancelOrderAssignment(user, id, allocationId);
    return this.service.get(user, id);
  }
}
