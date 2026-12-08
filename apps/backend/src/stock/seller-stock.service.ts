import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, type User } from "../generated/prisma/client.js";
import { toDate, toIso } from "../consumption/consumption.rollup.js";
import { assignedMilli, ORDER_STOCK_INCLUDE, PIECE_FILL_SELECT } from "../common/order-fill.js";
import { buyerProblemOf, ORDER_TERMS_INCLUDE, orderTerms } from "../common/order-terms.js";
import { FeedService } from "../feed/feed.service.js";
import { SupplyDemandService } from "../supply-demand/supply-demand.service.js";
import { OfferSyncService } from "../offers/offer-sync.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { GROWING_STATUSES, ProducePlansService } from "../produce-plans/produce-plans.service.js";
import { fromMilli, milli } from "../supply-demand/demand.mapper.js";
import type {
  AssignOrderStockDto,
  OrderStockPlanDto,
  ReceiveStockDto,
  ReceiveStockResultDto,
  SellerIncomingDto,
} from "./dto/stock.dto.js";
import { planAllocation, type PlannedLine } from "./stock-allocation.js";
import { newCode, StockLotsService } from "./stock-lots.service.js";
import { LOT_INCLUDE, lotCopy, type LotRow, toLotDto, today } from "./stock.service.js";
import { factsOf, notify } from "../notifications/notify.js";
import { tellSupplier } from "../notifications/supply-events.js";

const ORDER_INCLUDE = {
  ...ORDER_TERMS_INCLUDE,
  pieces: { select: { id: true, ...PIECE_FILL_SELECT } },
  ...ORDER_STOCK_INCLUDE,
} as const satisfies Prisma.SellerOrderInclude;
type OrderRow = Prisma.SellerOrderGetPayload<{ include: typeof ORDER_INCLUDE }>;

const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`.trim();
const num = (d: Prisma.Decimal) => d.toNumber();

/**
 * A seller's stock: what they asked suppliers for and are still waiting on (incoming), receiving it into lots
 * (batches) or straight to the buyer, and assigning lots to their orders.
 * Lots, quality checks, waste and market posts work as for buyers (StockService). Every query is scoped to the seller.
 */
@Injectable()
export class SellerStockService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stockLots: StockLotsService,
    private readonly feed: FeedService,
    private readonly offers: OfferSyncService,
    private readonly supplyDemand: SupplyDemandService,
    private readonly producePlans: ProducePlansService,
  ) {}

  /**
   * Accepted purchases for stock not received yet (from the market, and off-market from traders), order pieces not
   * received yet, and (suppliers) their own crops not harvested yet, soonest first.
   */
  async incoming(seller: User): Promise<SellerIncomingDto[]> {
    const [purchases, pieces, trades, supplies, plans] = await Promise.all([
      this.prisma.offerRequest.findMany({
        where: { requesterId: seller.id, forStock: true, status: "ACCEPTED", receivedAt: null, stockOfferId: null },
        include: { poster: { select: { firstName: true, lastName: true } } },
      }),
      this.prisma.orderPiece.findMany({
        where: {
          status: { in: ["PENDING", "CONFIRMED"] },
          order: { sellerId: seller.id, status: { in: ["IN_PROGRESS", "READY"] } },
        },
        include: { order: { include: ORDER_TERMS_INCLUDE } },
      }),
      this.prisma.tradeRequest.findMany({
        where: { sellerId: seller.id, direction: "BUY", forStock: true, status: "ACCEPTED", receivedAt: null },
        include: { trader: { select: { name: true } } },
      }),
      this.prisma.supply.findMany({
        where: { userId: seller.id, status: { in: ["PENDING", "AGREED"] } },
        include: { demand: { select: { productName: true, unit: true, period: true, periodStart: true } } },
      }),
      this.prisma.producePlan.findMany({ where: { userId: seller.id, status: { in: [...GROWING_STATUSES] } } }),
    ]);
    const rows: SellerIncomingDto[] = [
      ...purchases.map((r) => ({
        kind: "PURCHASE" as const,
        id: r.id,
        product: r.productName,
        unit: r.unit,
        quantity: num(r.quantity),
        unitPrice: num(r.unitPrice),
        supplierName: fullName(r.poster),
        date: toIso(r.date),
        status: "ACCEPTED" as const,
        orderId: null,
        orderBuyer: null,
        demandId: null,
        demandLabel: null,
        cropStatus: null,
        notes: r.notes,
      })),
      ...pieces.map((p) => ({
        kind: "PIECE" as const,
        id: p.id,
        product: orderTerms(p.order).productName,
        unit: orderTerms(p.order).unit,
        quantity: num(p.quantity),
        unitPrice: p.unitPrice ? num(p.unitPrice) : null,
        supplierName: p.supplierName,
        date: toIso(p.date),
        status: p.status as "PENDING" | "CONFIRMED",
        orderId: p.order.id,
        orderBuyer: orderTerms(p.order).buyerName,
        demandId: null,
        demandLabel: null,
        cropStatus: null,
        notes: p.notes,
      })),
      ...trades.map((t) => ({
        kind: "TRADE" as const,
        id: t.id,
        product: t.productName,
        unit: t.unit,
        quantity: num(t.quantity),
        unitPrice: t.unitPrice ? num(t.unitPrice) : null,
        supplierName: t.trader.name,
        date: toIso(t.date),
        status: "ACCEPTED" as const,
        orderId: null,
        orderBuyer: null,
        demandId: null,
        demandLabel: null,
        cropStatus: null,
        notes: t.notes,
      })),
      ...supplies.map((s) => ({
        kind: "SUPPLY" as const,
        id: s.id,
        product: s.demand.productName,
        unit: s.demand.unit,
        quantity: num(s.quantity),
        unitPrice: s.unitPrice ? num(s.unitPrice) : null,
        supplierName: s.supplierName,
        date: toIso(s.date),
        status: s.status as "PENDING" | "AGREED",
        orderId: null,
        orderBuyer: null,
        demandId: s.demandId,
        demandLabel: `${s.demand.period.toLowerCase()} from ${toIso(s.demand.periodStart)}`,
        cropStatus: null,
        notes: s.notes,
      })),
      ...plans.map((p) => ({
        kind: "PRODUCE" as const,
        id: p.id,
        product: p.productName,
        unit: p.unit,
        quantity: num(p.expectedQuantity),
        unitPrice: null,
        supplierName: fullName(seller),
        date: toIso(p.harvestFrom),
        status: p.status === "PLANNED" ? ("PENDING" as const) : ("AGREED" as const),
        orderId: null,
        orderBuyer: null,
        demandId: null,
        demandLabel: null,
        cropStatus: p.status as "PLANNED" | "PLANTED" | "GROWING",
        notes: p.statusNote ?? p.notes,
      })),
    ];
    return rows.sort((a, b) => a.date.localeCompare(b.date));
  }

  /**
   * Marks incoming supply received. STOCK: it becomes a lot awaiting its quality check; a piece's lot is assigned to
   * its order right away (up to what the order still needs), so the order stays covered. DIRECT (pieces only): the
   * piece is RECEIVED and goes to the buyer with the order, as before.
   */
  async receive(seller: User, dto: ReceiveStockDto): Promise<ReceiveStockResultDto> {
    const day = toDate(today());
    return this.prisma.$transaction(async (tx) => {
      if (dto.kind === "PRODUCE") {
        if (dto.mode !== "STOCK") throw new BadRequestException("Your own produce goes into your stock when it's harvested.");
        const lot = await this.producePlans.harvest(tx, seller, dto.id, dto.quantity, today(), undefined, dto.confirmShortfall);
        return { lotId: lot.lotId, lotCode: lot.lotCode, assigned: 0 };
      }

      if (dto.kind === "PURCHASE") {
        if (dto.mode !== "STOCK") throw new BadRequestException("Stock you bought has no order to go to, so it goes into your stock.");
        const req = await tx.offerRequest.findFirst({
          where: { id: dto.id, requesterId: seller.id, forStock: true, status: "ACCEPTED" },
          include: { poster: { select: { firstName: true, lastName: true } } },
        });
        if (!req) throw new NotFoundException("Purchase not found.");
        if (req.stockOfferId) throw new BadRequestException("You already listed this purchase as your stock on the market.");
        const quantity = this.receivedQuantity(dto.quantity, req.quantity, req.unit);
        const { count } = await tx.offerRequest.updateMany({ where: { id: req.id, receivedAt: null }, data: { receivedAt: new Date() } });
        if (count === 0) throw new ConflictException("This purchase was already received.");
        const received = { type: "RECEIVED", target: "OFFER", targetId: req.offerId } as const;
        await notify(tx, { ...received, userId: req.posterId, actor: seller, ...factsOf(req), quantity });
        const lot = await this.stockLots.createLot(tx, {
          userId: seller.id,
          source: { offerRequestId: req.id },
          productId: null,
          productName: req.productName,
          unit: req.unit,
          supplierName: fullName(req.poster),
          quantity,
          stockedAt: day,
          notes: null,
        });
        return { lotId: lot.id, lotCode: lot.code, assigned: 0 };
      }

      if (dto.kind === "SUPPLY") {
        if (dto.mode !== "STOCK") throw new BadRequestException("A supply for your stock demand goes into your stock.");
        const supply = await tx.supply.findFirst({
          where: { id: dto.id, userId: seller.id },
          include: { demand: { select: { productId: true, productName: true, unit: true } } },
        });
        if (!supply) throw new NotFoundException("Supply not found.");
        if (supply.status !== "PENDING" && supply.status !== "AGREED") throw new ConflictException("This supply was already received or is cancelled.");
        let existing = supply;
        const quantity = this.receivedQuantity(dto.quantity, supply.quantity, supply.demand.unit);
        if (!quantity.equals(supply.quantity)) {
          existing = { ...supply, ...(await tx.supply.update({ where: { id: supply.id }, data: { quantity } })) };
        }
        await this.supplyDemand.applySupplyStatus(tx, seller.id, existing, { status: "SUPPLIED", date: today(), unitPrice: dto.unitPrice });
        await tellSupplier(tx, supply.id, "RECEIVED", seller);
        const lot = await tx.stockLot.findUniqueOrThrow({ where: { supplyId: supply.id }, select: { id: true, code: true } });
        return { lotId: lot.id, lotCode: lot.code, assigned: 0 };
      }

      if (dto.kind === "TRADE") {
        if (dto.mode !== "STOCK") throw new BadRequestException("Stock you bought has no order to go to, so it goes into your stock.");
        const trade = await tx.tradeRequest.findFirst({
          where: { id: dto.id, sellerId: seller.id, direction: "BUY", forStock: true, status: "ACCEPTED" },
          include: { trader: { select: { name: true } } },
        });
        if (!trade) throw new NotFoundException("Purchase not found.");
        const quantity = this.receivedQuantity(dto.quantity, trade.quantity, trade.unit);
        const { count } = await tx.tradeRequest.updateMany({ where: { id: trade.id, receivedAt: null }, data: { receivedAt: new Date() } });
        if (count === 0) throw new ConflictException("This purchase was already received.");
        const lot = await this.stockLots.createLot(tx, {
          userId: seller.id,
          source: { tradeRequestId: trade.id },
          productId: null,
          productName: trade.productName,
          unit: trade.unit,
          supplierName: trade.trader.name,
          quantity,
          stockedAt: day,
          notes: null,
        });
        return { lotId: lot.id, lotCode: lot.code, assigned: 0 };
      }

      const piece = await tx.orderPiece.findFirst({
        where: { id: dto.id, order: { sellerId: seller.id } },
        select: { id: true, orderId: true, quantity: true, status: true, supplierName: true, supplierUserId: true, date: true },
      });
      if (!piece) throw new NotFoundException("Order piece not found.");
      const order = await this.loadOrder(tx, seller, piece.orderId);
      this.checkEditable(order);
      if (piece.status !== "PENDING" && piece.status !== "CONFIRMED") {
        throw new ConflictException("This piece was already received or is cancelled.");
      }
      const { count } = await tx.orderPiece.updateMany({
        where: { id: piece.id, status: { in: ["PENDING", "CONFIRMED"] } },
        data: { status: "RECEIVED" },
      });
      if (count === 0) throw new ConflictException("This piece changed meanwhile. Reload and try again.");
      if (piece.supplierUserId) {
        const theirs = await tx.sellerOrder.findFirst({ where: { request: { pieceId: piece.id } }, select: { id: true } });
        const terms = orderTerms(order);
        await notify(tx, {
          userId: piece.supplierUserId,
          type: "RECEIVED",
          target: "ORDER",
          targetId: theirs?.id,
          actor: seller,
          product: terms.productName,
          quantity: piece.quantity,
          unit: terms.unit,
          date: piece.date,
        });
      }

      let result: ReceiveStockResultDto = { lotId: null, lotCode: null, assigned: 0 };
      if (dto.mode === "STOCK") {
        const terms = orderTerms(order);
        const quantity = this.receivedQuantity(dto.quantity, piece.quantity, terms.unit);
        const lot = await this.stockLots.createLot(tx, {
          userId: seller.id,
          source: { pieceId: piece.id },
          productId: null,
          productName: terms.productName,
          unit: terms.unit,
          supplierName: piece.supplierName,
          quantity,
          stockedAt: day,
          notes: null,
        });
        // The piece now counts through its lot: assign what the order still needs (without this piece) from it.
        const open = Math.max(0, milli(num(terms.quantity)) - assignedMilli(order, piece.id));
        const take = new Prisma.Decimal(fromMilli(Math.min(open, milli(num(quantity)))));
        if (take.gt(0)) {
          const row = await tx.stockLot.findUniqueOrThrow({ where: { id: lot.id }, include: LOT_INCLUDE });
          await this.writeAssignment(tx, seller, order, [{ lot: row, take }], take, "Received into stock for this order");
        }
        result = { lotId: lot.id, lotCode: lot.code, assigned: num(take) };
      }
      await this.feed.syncOrder(tx, order.id);
      await this.offers.syncForOrder(tx, order.id);
      return result;
    });
  }

  /** Which lots would cover (part of) an order, without changing anything. */
  async previewForOrder(seller: User, orderId: string, dto: AssignOrderStockDto): Promise<OrderStockPlanDto> {
    const order = await this.loadOrder(this.prisma, seller, orderId);
    return (await this.plan(this.prisma, seller, order, dto)).result;
  }

  /** Assigns stock from lots to an order (plan recomputed and re-checked inside the transaction). */
  async assignToOrder(seller: User, orderId: string, dto: AssignOrderStockDto): Promise<OrderStockPlanDto> {
    return this.prisma.$transaction(async (tx) => {
      const order = await this.loadOrder(tx, seller, orderId);
      this.checkEditable(order);
      const { lines, result } = await this.plan(tx, seller, order, dto);
      if (milli(dto.quantity) > milli(result.open)) {
        throw new BadRequestException(`Only ${result.open} ${orderTerms(order).unit} of this order is left to assign; use that much or less.`);
      }
      if (lines.length === 0) throw new BadRequestException("There's no usable stock of this product for this order.");
      if (result.shortfall > 0) {
        const u = orderTerms(order).unit;
        throw new ConflictException(`Your stock covers only ${result.covered} ${u} of the ${result.requested} ${u}. Assign ${result.covered} ${u} instead.`);
      }
      const covered = lines.reduce((s, l) => s.add(l.take), new Prisma.Decimal(0));
      await this.writeAssignment(tx, seller, order, lines, covered, null);
      await this.feed.syncOrder(tx, orderId);
      await this.offers.syncForOrder(tx, orderId);
      return result;
    });
  }

  /** Takes stock assigned to an order back into its lots (only while the order is open). */
  async cancelOrderAssignment(seller: User, orderId: string, allocationId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const order = await this.loadOrder(tx, seller, orderId);
      if (order.status === "DELIVERED") throw new BadRequestException("This order is delivered; its stock was released to the buyer.");
      if (order.status === "CANCELLED") throw new BadRequestException("This order is cancelled.");
      const allocation = await tx.stockAllocation.findFirst({ where: { id: allocationId, orderId, userId: seller.id }, select: { id: true } });
      if (!allocation) throw new NotFoundException("Assigned stock not found.");
      if (!(await this.stockLots.cancelAllocation(tx, allocationId, "Taken back from the order"))) {
        throw new ConflictException("This stock was already taken back.");
      }
      await this.feed.syncOrder(tx, orderId);
      await this.offers.syncForOrder(tx, orderId);
    });
  }

  // ---- Helpers ----

  private async loadOrder(db: Prisma.TransactionClient, seller: User, orderId: string): Promise<OrderRow> {
    const order = await db.sellerOrder.findFirst({ where: { id: orderId, sellerId: seller.id }, include: ORDER_INCLUDE });
    if (!order) throw new NotFoundException("Order not found.");
    return order;
  }

  /** Stock can be assigned only while the order is open and the buyer still expects it. */
  private checkEditable(order: OrderRow) {
    if (order.status === "DELIVERED") throw new BadRequestException("This order is delivered; its stock can't change.");
    if (order.status === "CANCELLED") throw new BadRequestException("This order is cancelled; its stock can't change.");
    if (buyerProblemOf(orderTerms(order))) {
      throw new BadRequestException("The buyer cancelled or removed this supply. Contact the buyer before assigning stock.");
    }
  }

  private receivedQuantity(given: number | undefined, ordered: Prisma.Decimal, unit: string): Prisma.Decimal {
    if (given === undefined) return ordered;
    if (milli(given) > milli(num(ordered))) throw new BadRequestException(`Only ${num(ordered)} ${unit} was ordered; enter that much or less.`);
    return new Prisma.Decimal(given);
  }

  /**
   * The plan for an order: lots of the order's product and unit, good on the order's day (or today if that has passed).
   * Without lotIds, first expiry first (FEFO), then first in first out; with lotIds, those lots in the given order.
   */
  private async plan(db: Prisma.TransactionClient, seller: User, order: OrderRow, dto: AssignOrderStockDto) {
    const r = orderTerms(order);
    const now = today();
    const day = toIso(r.date) > now ? toIso(r.date) : now;
    const lots = await db.stockLot.findMany({
      where: { userId: seller.id, remaining: { gt: 0 }, unit: r.unit, productName: { equals: r.productName, mode: "insensitive" } },
      include: LOT_INCLUDE,
    });
    const requested = new Prisma.Decimal(dto.quantity);
    const auto = planAllocation(lots, requested, day);
    let lines: PlannedLine<LotRow>[] = auto.lines;
    if (dto.lotIds) {
      const usable = new Map(lots.filter((l) => !auto.expired.includes(l) && !auto.awaitingInspection.includes(l)).map((l) => [l.id, l]));
      lines = [];
      let left = requested;
      for (const id of dto.lotIds) {
        const lot = usable.get(id);
        if (!lot) throw new BadRequestException("Choose inspected lots of this product that are still within best-before.");
        if (left.lte(0)) break;
        const take = Prisma.Decimal.min(lot.remaining, left);
        lines.push({ lot, take });
        left = left.sub(take);
      }
    }
    const covered = lines.reduce((s, l) => s.add(l.take), new Prisma.Decimal(0));
    const open = fromMilli(Math.max(0, milli(num(r.quantity)) - assignedMilli(order)));
    const usableLots = lots
      .filter((l) => !auto.expired.includes(l) && !auto.awaitingInspection.includes(l))
      .sort((a, b) => a.remaining.comparedTo(b.remaining));
    const result: OrderStockPlanDto = {
      requested: num(requested),
      covered: num(covered),
      shortfall: num(requested.sub(covered)),
      available: num(auto.available),
      open,
      lines: lines.map(({ lot, take }) => ({ lot: toLotDto(lot, day), take: num(take) })),
      usable: usableLots.map((l) => toLotDto(l, day)),
      awaitingInspectionLots: auto.awaitingInspection.length,
      expiredLots: auto.expired.length,
    };
    return { lines, result };
  }

  /** Writes an order assignment: a stock allocation (REL code) with one USED release per lot, taking from each lot. */
  private async writeAssignment(
    tx: Prisma.TransactionClient,
    seller: User,
    order: OrderRow,
    lines: PlannedLine<LotRow>[],
    covered: Prisma.Decimal,
    reason: string | null,
  ): Promise<void> {
    const first = lines[0].lot;
    const now = new Date();
    let code = newCode("REL", now);
    for (let i = 0; i < 5 && (await tx.stockAllocation.findUnique({ where: { code }, select: { id: true } })); i++) code = newCode("REL", now);
    const allocation = await tx.stockAllocation.create({
      data: {
        code,
        userId: seller.id,
        orderId: order.id,
        productId: first.productId,
        productName: orderTerms(order).productName,
        categoryName: first.categoryName,
        unit: orderTerms(order).unit,
        neededOn: orderTerms(order).date,
        requested: covered,
        covered,
        shortfall: 0,
        reason,
      },
    });
    for (const [i, { lot, take }] of lines.entries()) {
      const { count } = await tx.stockLot.updateMany({ where: { id: lot.id, remaining: { gte: take } }, data: { remaining: { decrement: take } } });
      if (count === 0) throw new ConflictException("Stock changed meanwhile. Check stock again.");
      await tx.stockRelease.create({
        data: {
          lotId: lot.id,
          ...lotCopy(lot),
          allocationId: allocation.id,
          position: i + 1,
          kind: "USED",
          quantity: take,
          remainingAfter: lot.remaining.sub(take),
          quality: lot.quality,
          bestBefore: lot.bestBefore,
          reason,
        },
      });
    }
  }
}
