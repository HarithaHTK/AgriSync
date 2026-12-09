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
  AllocateStockDto,
  CreateStockLotDto,
  SellStockDto,
  StockMarketPostDto,
  WasteRecordDto,
  WasteStockDto,
  CancelStockAllocationDto,
  AllocationPlanDto,
  DiscardStockDto,
  IncomingSupplyDto,
  InspectStockLotDto,
  ListStockLotsQueryDto,
  StockAllocationDto,
  StockFinanceDto,
  StockInsightDto,
  StockLotDto,
  ReceiveStockDto,
  ReceiveStockResultDto,
  SellerIncomingDto,
} from "./dto/stock.dto.js";
import { SellerStockService } from "./seller-stock.service.js";
import { StockService } from "./stock.service.js";

@ApiTags("stock")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not a buyer, seller or supplier (some routes are for some of them only)." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER", "SUPPLIER")
@Controller("stock")
export class StockController {
  constructor(
    private readonly service: StockService,
    private readonly seller: SellerStockService,
  ) {}

  @Get("lots")
  @ApiOperation({
    summary: "Your stock lots",
    description:
      "Buyers: every supply marked SUPPLIED becomes a lot with a unique code. Sellers: every purchase or order piece " +
      "received into stock does. IN_STOCK (default): lots with something left, " +
      "soonest best-before first (uninspected lots on top). HISTORY: emptied lots, most recently changed first.",
  })
  @ApiOkResponse({ type: [StockLotDto] })
  @ApiBadRequestResponse({ description: "Invalid view." })
  lots(@CurrentUser() user: User, @Query() query: ListStockLotsQueryDto): Promise<StockLotDto[]> {
    return this.service.listLots(user, query);
  }

  @Post("lots")
  @ApiOperation({
    summary: "Add stock by hand",
    description:
      "A lot for stock that didn't come through a delivery or purchase, into In stock, Extra or Waste. From there it works " +
      "like any lot (quality check, allocate or assign, post to the market, move to waste). Stock on its way is a supply on " +
      "one of your demands (buyers, POST /api/supplies) or a buying request for your stock (sellers, POST /api/trade-requests).",
  })
  @ApiCreatedResponse({ type: StockLotDto })
  @ApiBadRequestResponse({ description: "Validation failed: not your product, a future day, a bad quality check, or EXTRA without one." })
  createLot(@CurrentUser() user: User, @Body() dto: CreateStockLotDto): Promise<StockLotDto> {
    return this.service.createManual(user, dto);
  }

  @Get("lots/by-code/:code")
  @ApiOperation({ summary: "Find a lot by the code on the physical stock", description: "Case-insensitive." })
  @ApiOkResponse({ type: StockLotDto })
  @ApiNotFoundResponse({ description: "None of your lots has that code." })
  byCode(@CurrentUser() user: User, @Param("code") code: string): Promise<StockLotDto> {
    return this.service.findByCode(user, code);
  }

  @Patch("lots/:id/inspection")
  @ApiOperation({
    summary: "Record a lot's quality inspection",
    description: "Quality and best-before make the lot available for allocation. Can be updated any time.",
  })
  @ApiOkResponse({ type: StockLotDto })
  @ApiBadRequestResponse({ description: "Validation failed, or best-before is before the stocked day." })
  @ApiNotFoundResponse({ description: "Stock lot not found." })
  inspect(
    @CurrentUser() user: User,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: InspectStockLotDto,
  ): Promise<StockLotDto> {
    return this.service.inspect(user, id, dto);
  }

  @Post("lots/:id/discard")
  @ApiOperation({ summary: "Discard (part of) a lot", description: "For spoiled or expired stock. Counts as waste in the history." })
  @ApiCreatedResponse({ type: StockLotDto })
  @ApiBadRequestResponse({ description: "Validation failed, or more than is left." })
  @ApiNotFoundResponse({ description: "Stock lot not found." })
  @ApiConflictResponse({ description: "The lot changed meanwhile." })
  discard(
    @CurrentUser() user: User,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: DiscardStockDto,
  ): Promise<StockLotDto> {
    return this.service.discard(user, id, dto);
  }

  @Post("lots/:id/market")
  @ApiOperation({
    summary: "Post stock from a lot to the market",
    description:
      "The quantity is set aside from the lot and an open offer goes up (your My stocks → On market), on sale from " +
      "today until the lot's best-before. Take back what doesn't sell with POST /stock/market/:offerId/take-back.",
  })
  @ApiCreatedResponse({ type: StockLotDto })
  @ApiBadRequestResponse({ description: "Not inspected, past best-before, more than is left, or validation failed." })
  @ApiNotFoundResponse({ description: "Stock lot not found." })
  @ApiConflictResponse({ description: "The lot changed meanwhile." })
  sell(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string, @Body() dto: SellStockDto): Promise<StockLotDto> {
    return this.service.sell(user, id, dto);
  }

  @Post("lots/:id/waste")
  @ApiOperation({ summary: "Move everything left in a lot to waste", description: "E.g. past best-before. Listed under GET /stock/waste." })
  @ApiCreatedResponse({ type: StockLotDto })
  @ApiBadRequestResponse({ description: "Nothing is left in the lot." })
  @ApiNotFoundResponse({ description: "Stock lot not found." })
  @ApiConflictResponse({ description: "The lot changed meanwhile." })
  waste(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string, @Body() dto: WasteStockDto): Promise<StockLotDto> {
    return this.service.waste(user, id, dto);
  }

  @Get("waste")
  @ApiOperation({ summary: "Waste records", description: "Stock moved to waste or discarded from your lots, newest first." })
  @ApiOkResponse({ type: [WasteRecordDto] })
  wasteRecords(@CurrentUser() user: User): Promise<WasteRecordDto[]> {
    return this.service.listWaste(user);
  }

  @Post("market/:offerId/take-back")
  @ApiOperation({
    summary: "Take back unsold stock from a market post",
    description:
      "What hasn't sold goes back into the lot. Nothing sold: the post is removed (returns null). Something sold: the " +
      "post closes at what sold.",
  })
  @ApiCreatedResponse({ type: StockMarketPostDto })
  @ApiBadRequestResponse({ description: "It has all sold." })
  @ApiNotFoundResponse({ description: "Market post from stock not found." })
  takeBack(@CurrentUser() user: User, @Param("offerId", ParseUUIDPipe) offerId: string): Promise<StockMarketPostDto | null> {
    return this.service.takeBack(user, offerId);
  }

  @Roles("BUYER")
  @Post("allocate/preview")
  @ApiOperation({
    summary: "Check which lots cover a need",
    description:
      "Uses lots that are inspected, still within best-before on the day it's needed (default today; a later day " +
      "plans ahead) and not empty, earliest best-before first (FEFO; ties: stocked first). Also reports supplies expected " +
      "by that day. Changes nothing.",
  })
  @ApiCreatedResponse({ type: AllocationPlanDto })
  @ApiBadRequestResponse({ description: "Validation failed." })
  @ApiNotFoundResponse({ description: "Product not found." })
  preview(@CurrentUser() user: User, @Body() dto: AllocateStockDto): Promise<AllocationPlanDto> {
    return this.service.preview(user, dto);
  }

  @Roles("BUYER")
  @Post("allocate")
  @ApiOperation({
    summary: "Release stock for a need",
    description:
      "Same plan as the preview (recomputed now), then takes each line out of its lot, so it's set aside even when " +
      "it's needed on a later day. If current stock can't cover the whole quantity, it's refused (409) unless " +
      "allowPartial is true; then it releases what's available.",
  })
  @ApiCreatedResponse({ type: AllocationPlanDto })
  @ApiBadRequestResponse({ description: "Validation failed, or no usable stock." })
  @ApiNotFoundResponse({ description: "Product not found." })
  @ApiConflictResponse({ description: "Stock changed meanwhile, or only part is covered and allowPartial wasn't set." })
  allocate(@CurrentUser() user: User, @Body() dto: AllocateStockDto): Promise<AllocationPlanDto> {
    return this.service.allocate(user, dto);
  }

  @Roles("BUYER")
  @Get("allocations")
  @ApiOperation({
    summary: "Your releases from stock",
    description: "Every release (POST /stock/allocate) with its release plan: the lots used, in order, as they were then. Newest first.",
  })
  @ApiOkResponse({ type: [StockAllocationDto] })
  allocations(@CurrentUser() user: User): Promise<StockAllocationDto[]> {
    return this.service.listAllocations(user);
  }

  @Roles("BUYER")
  @Post("allocations/:id/cancel")
  @ApiOperation({
    summary: "Cancel a release",
    description:
      "For a release made by mistake: every lot gets its quantity back. The release stays listed, marked cancelled, " +
      "and no longer counts as used.",
  })
  @ApiCreatedResponse({ type: StockAllocationDto })
  @ApiNotFoundResponse({ description: "Release not found." })
  @ApiConflictResponse({ description: "Already cancelled." })
  cancelAllocation(
    @CurrentUser() user: User,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: CancelStockAllocationDto,
  ): Promise<StockAllocationDto> {
    return this.service.cancelAllocation(user, id, dto);
  }

  @Roles("BUYER")
  @Get("incoming")
  @ApiOperation({
    summary: "Stock on its way",
    description: "Your supplies that are PENDING (accepted, may come) or AGREED (confirmed to come soon), soonest first.",
  })
  @ApiOkResponse({ type: [IncomingSupplyDto] })
  incoming(@CurrentUser() user: User): Promise<IncomingSupplyDto[]> {
    return this.service.incoming(user);
  }

  @Roles("BUYER", "SELLER", "SUPPLIER")
  @Get("insights")
  @ApiOperation({ summary: "How each product's stock behaved", description: "From all your lots and incoming supplies." })
  @ApiOkResponse({ type: [StockInsightDto] })
  insights(@CurrentUser() user: User): Promise<StockInsightDto[]> {
    return this.service.insights(user);
  }

  @Roles("BUYER", "SELLER", "SUPPLIER")
  @Get("finance")
  @ApiOperation({
    summary: "How money moves through your stock",
    description:
      "What you paid for each lot and where it went (in stock, used, on market, sold, wasted), what market sales earned, " +
      "and what incoming supplies will cost. Money is quantity × the supply's unit price.",
  })
  @ApiOkResponse({ type: StockFinanceDto })
  finance(@CurrentUser() user: User): Promise<StockFinanceDto> {
    return this.service.finance(user);
  }

  // ---- Sellers ----

  @Get("seller/incoming")
  @Roles("SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "Supply on its way to you",
    description: "Accepted purchases for your stock not received yet, and suppliers' pieces of your orders not received yet, soonest first.",
  })
  @ApiOkResponse({ type: [SellerIncomingDto] })
  sellerIncoming(@CurrentUser() user: User): Promise<SellerIncomingDto[]> {
    return this.seller.incoming(user);
  }

  @Post("seller/receive")
  @Roles("SELLER", "SUPPLIER")
  @ApiOperation({
    summary: "Receive incoming supply",
    description:
      "STOCK: it becomes a lot (batch) with a code, awaiting its quality check; an order piece's lot is assigned to its " +
      "order right away (outgoing). DIRECT (order pieces only): it goes straight to the buyer with the order, no lot.",
  })
  @ApiCreatedResponse({ type: ReceiveStockResultDto })
  @ApiBadRequestResponse({ description: "Validation failed, the order can't change, or more than was ordered." })
  @ApiNotFoundResponse({ description: "Purchase or piece not found." })
  @ApiConflictResponse({ description: "Already received, or it changed meanwhile." })
  sellerReceive(@CurrentUser() user: User, @Body() dto: ReceiveStockDto): Promise<ReceiveStockResultDto> {
    return this.seller.receive(user, dto);
  }

}
