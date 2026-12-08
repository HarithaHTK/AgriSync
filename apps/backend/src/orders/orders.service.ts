import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma, User } from "../generated/prisma/client.js";
import { periodEnd, toDate, toIso } from "../consumption/consumption.rollup.js";
import { FeedService } from "../feed/feed.service.js";
import { OfferSyncService } from "../offers/offer-sync.service.js";
import { normalizeVisibleTo } from "../common/visible-to.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { fromMilli, milli } from "../supply-demand/demand.mapper.js";
import { SupplyDemandService } from "../supply-demand/supply-demand.service.js";
import { assignedMilli, countsTowardOrder, fromMarketPostMilli, fromStockMilli } from "../common/order-fill.js";
import { StockLotsService } from "../stock/stock-lots.service.js";
import { buyerProblemOf, ORDER_TERMS_INCLUDE, orderTerms } from "../common/order-terms.js";
import { lockRow } from "../common/lock.js";
import { planRiskOf } from "../produce-plans/plan-capacity.js";
import { LOT_COST_SELECT, lotUnitCost } from "../stock/lot-cost.js";
import type { CreateManualOrderDto, CreateOrderPieceDto, OrderDto, OrderPieceDto, UpdateOrderDto, UpdateOrderPieceDto } from "./dto/order.dto.js";
import { factsOf, notify } from "../notifications/notify.js";

const ORDER_INCLUDE = {
  ...ORDER_TERMS_INCLUDE,
  // Orders from a deal on a crop sold before harvest: the plan, to flag the order at risk (see plan-capacity.ts).
  request: {
    include: {
      ...ORDER_TERMS_INCLUDE.request.include,
      offerRequest: {
        select: {
          offer: {
            select: {
              stockLotId: true,
              stockLot: { select: { code: true, ...LOT_COST_SELECT } },
              producePlan: { select: { status: true, harvestedQuantity: true, offers: { select: { taken: true } } } },
            },
          },
        },
      },
    },
  },
  fromTrade: { select: { id: true } },
  pieces: { orderBy: [{ date: "asc" }, { createdAt: "asc" }], include: { stockLot: { select: { id: true, code: true } } } },
  stockAllocations: {
    where: { cancelledAt: null },
    orderBy: { createdAt: "asc" },
    include: {
      releases: {
        where: { cancelledAt: null },
        orderBy: { position: "asc" },
        include: {
          lot: {
            select: {
              code: true,
              supplierName: true,
              ...LOT_COST_SELECT,
            },
          },
        },
      },
    },
  },
  feedPost: { select: { id: true, status: true, visibleTo: true } },
  _count: { select: { supplierRequests: { where: { status: "PENDING" } } } },
} as const satisfies Prisma.SellerOrderInclude;
type OrderRow = Prisma.SellerOrderGetPayload<{ include: typeof ORDER_INCLUDE }>;
type PieceRow = OrderRow["pieces"][number];

const isRealDate = (iso: string) => !Number.isNaN(toDate(iso).getTime()) && toIso(toDate(iso)) === iso;
/** LKR to 2 decimals. */
const money = (n: number) => Math.round(n * 100) / 100;

const toPieceDto = (p: PieceRow): OrderPieceDto => ({
  id: p.id,
  supplierName: p.supplierName,
  supplierPhone: p.supplierPhone,
  quantity: p.quantity.toNumber(),
  unitPrice: p.unitPrice?.toNumber() ?? null,
  date: toIso(p.date),
  notes: p.notes,
  status: p.status,
  supplierUserId: p.supplierUserId,
  lotId: p.stockLot?.id ?? null,
  lotCode: p.stockLot?.code ?? null,
  createdAt: p.createdAt.toISOString(),
});

/** What the seller paid per unit for a lot's stock, when known (see lot-cost.ts). */
const lotPrice = lotUnitCost;

function toOrderDto(o: OrderRow): OrderDto {
  const r = orderTerms(o);
  const quantity = r.quantity.toNumber();
  const unitPrice = r.unitPrice.toNumber();
  // Pieces received into stock count through the stock assigned from their lots, not as pieces (no double count).
  const active = o.pieces.filter(countsTowardOrder);
  const stockLines = o.stockAllocations.flatMap((a) => a.releases);
  // Stock from the owner's lots: assigned to the order, or set aside on the market post the deal came from.
  const fromStock = fromStockMilli(o) + fromMarketPostMilli(o);
  const assigned = assignedMilli(o);
  const received = active.filter((p) => p.status === "RECEIVED").reduce((n, p) => n + milli(p.quantity.toNumber()), 0) + fromStock;
  const pieceCost = active.reduce((n, p) => n + (p.unitPrice ? p.quantity.toNumber() * p.unitPrice.toNumber() : 0), 0);
  const postLot = o.request?.offerRequest?.offer?.stockLot ?? null;
  const postCost = postLot ? quantity * (lotPrice(postLot)?.toNumber() ?? 0) : 0;
  const stockCost = stockLines.reduce((n, r) => n + r.quantity.toNumber() * (lotPrice(r.lot)?.toNumber() ?? 0), 0) + postCost;
  const cost = money(pieceCost + stockCost);
  const revenue = money(quantity * unitPrice);
  const start = toIso(r.periodStart);
  return {
    id: o.id,
    requestId: o.requestId,
    source: r.source,
    trader: r.trader,
    fromTradeRequestId: o.fromTrade?.id ?? null,
    buyerName: r.buyerName,
    status: o.status,
    notes: o.notes,
    buyer: r.buyer ? { firstName: r.buyer.firstName, lastName: r.buyer.lastName } : { firstName: r.buyerName, lastName: "" },
    product: r.productName,
    unit: r.unit,
    period: r.period,
    periodStart: start,
    periodEnd: periodEnd(r.period, start),
    portionDueDate: r.portionDueDate ? toIso(r.portionDueDate) : null,
    quantity,
    unitPrice,
    date: toIso(r.date),
    buyerSupplyStatus: r.supply?.status ?? null,
    buyerPieceStatus: r.piece?.status ?? null,
    planRisk: (() => {
      const plan = o.request?.offerRequest?.offer?.producePlan;
      return plan && o.status !== "CANCELLED" && o.status !== "DELIVERED" ? planRiskOf(plan, plan.offers) : null;
    })(),
    pieces: o.pieces.map(toPieceDto),
    stock: o.stockAllocations.map((a) => ({
      id: a.id,
      code: a.code,
      quantity: a.covered.toNumber(),
      lines: a.releases.map((r) => ({
        lotId: r.lotId,
        lotCode: r.lotCode ?? r.lot?.code ?? "",
        supplierName: r.supplierName ?? r.lot?.supplierName ?? "",
        quality: r.quality,
        bestBefore: r.bestBefore ? toIso(r.bestBefore) : null,
        quantity: r.quantity.toNumber(),
      })),
      assignedAt: a.createdAt.toISOString(),
    })),
    fromStock: fromMilli(fromStock),
    assigned: fromMilli(assigned),
    received: fromMilli(received),
    unassigned: fromMilli(Math.max(0, milli(quantity) - assigned)),
    revenue,
    cost,
    margin: money(revenue - cost),
    costIncomplete:
      active.some((p) => p.unitPrice === null) || stockLines.some((r) => lotPrice(r.lot) === null) || (!!postLot && lotPrice(postLot) === null),
    post: o.feedPost ? { id: o.feedPost.id, status: o.feedPost.status, visibleTo: normalizeVisibleTo(o.feedPost.visibleTo) } : null,
    pendingRequests: o._count.supplierRequests,
    deliveredAt: o.deliveredAt?.toISOString() ?? null,
    createdAt: o.createdAt.toISOString(),
  };
}

/**
 * Orders: supply requests a buyer accepted, for the seller (or supplier) who sent them. They track each one through
 * to delivery; sellers can split it into pieces from smaller suppliers, and every piece change keeps the order's
 * suppliers' feed post in step. Every query is scoped to the order's owner.
 */
@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly supplyDemand: SupplyDemandService,
    private readonly feed: FeedService,
    private readonly offers: OfferSyncService,
    private readonly stockLots: StockLotsService,
  ) {}

  /** The user's orders, newest first; with `open`, only those still to deliver. */
  async list(seller: User, open = false): Promise<OrderDto[]> {
    const rows = await this.prisma.sellerOrder.findMany({
      where: { sellerId: seller.id, ...(open ? { status: { in: ["IN_PROGRESS", "READY"] } } : {}) },
      orderBy: { createdAt: "desc" },
      include: ORDER_INCLUDE,
    });
    return rows.map(toOrderDto);
  }

  /** An off-market order the seller enters for one of their traders. */
  async create(seller: User, dto: CreateManualOrderDto): Promise<OrderDto> {
    const id = await this.prisma.$transaction((tx) =>
      this.createManual(tx, seller, {
        traderId: dto.traderId,
        productName: dto.product,
        unit: dto.unit,
        quantity: dto.quantity,
        unitPrice: dto.unitPrice,
        date: dto.date,
        notes: dto.notes ?? null,
      }),
    );
    return this.get(seller, id);
  }

  /** Creates an off-market order (also used when an off-market selling request is accepted). Returns its id. */
  async createManual(
    tx: Prisma.TransactionClient,
    seller: User,
    v: { traderId: string; productName: string; unit: string; quantity: number | Prisma.Decimal; unitPrice: number | Prisma.Decimal; date: string; notes: string | null },
  ): Promise<string> {
    if (!isRealDate(v.date)) throw new BadRequestException("Choose a valid delivery day.");
    const trader = await tx.trader.findFirst({ where: { id: v.traderId, ownerId: seller.id }, select: { id: true } });
    if (!trader) throw new BadRequestException("Choose one of your traders.");
    const order = await tx.sellerOrder.create({
      data: {
        sellerId: seller.id,
        traderId: v.traderId,
        productName: v.productName,
        unit: v.unit,
        quantity: v.quantity,
        unitPrice: v.unitPrice,
        date: toDate(v.date),
        notes: v.notes,
      },
      select: { id: true },
    });
    return order.id;
  }

  async get(seller: User, id: string): Promise<OrderDto> {
    return toOrderDto(await this.find(seller, id));
  }

  private async find(seller: User, id: string): Promise<OrderRow> {
    const row = await this.prisma.sellerOrder.findFirst({ where: { id, sellerId: seller.id }, include: ORDER_INCLUDE });
    if (!row) throw new NotFoundException("Order not found.");
    return row;
  }

  /**
   * Changes status and/or notes, under a lock on the order so a racing deliver and cancel can't both win.
   * DELIVERED needs the whole quantity sourced (pieces + stock) and marks a market buyer's supply SUPPLIED.
   * CANCELLED unwinds everything the order set in motion (see cancelCascade).
   */
  async update(seller: User, id: string, dto: UpdateOrderDto): Promise<OrderDto> {
    await this.find(seller, id);
    await this.prisma.$transaction(async (tx) => {
      const order = await this.locked(tx, seller, id);
      const status = dto.status;
      const changing = !!status && status !== order.status;
      if (changing) {
        if (order.status === "DELIVERED") throw new BadRequestException("This order is already delivered.");
        if (order.status === "CANCELLED") throw new BadRequestException("This order is cancelled.");
      }
      if (changing && status === "DELIVERED") {
        const terms = orderTerms(order);
        const short = milli(terms.quantity.toNumber()) - assignedMilli(order);
        if (short > 0) {
          throw new BadRequestException(
            `Only ${fromMilli(assignedMilli(order))} of ${terms.quantity.toNumber()} ${terms.unit} is sourced (suppliers + your stock). ` +
              `Source the other ${fromMilli(short)} ${terms.unit} before delivering.`,
          );
        }
        await this.deliver(tx, seller, order);
      }
      if (changing && status === "CANCELLED") await this.cancelCascade(tx, seller, order);
      await tx.sellerOrder.update({
        where: { id },
        data: {
          ...(status ? { status } : {}),
          ...(changing && status === "DELIVERED" ? { deliveredAt: new Date() } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes || null } : {}),
        },
      });
      await this.feed.syncOrder(tx, id);
      await this.offers.syncForOrder(tx, id);
    });
    return this.get(seller, id);
  }

  /** Locks the order (see lockRow) and reads it fresh inside the transaction. */
  private async locked(tx: Prisma.TransactionClient, seller: User, id: string): Promise<OrderRow> {
    await lockRow(tx, "seller_orders", id);
    const row = await tx.sellerOrder.findFirst({ where: { id, sellerId: seller.id }, include: ORDER_INCLUDE });
    if (!row) throw new NotFoundException("Order not found.");
    return row;
  }

  /**
   * Cancelling an order unwinds what it set in motion, so nobody keeps counting on it:
   * - stock assigned from the seller's lots goes back into the lots;
   * - the buyer's supply is cancelled, so their demand (and feed post) reopens for other sellers;
   * - pieces not yet received are cancelled, and each supplier's own order for its piece with them (returning the
   *   supplier's stock); offers they came from get their quantity back through the offer sync;
   * - a supplier cancelling its order for a piece cancels that piece on the seller's order, reopening it there.
   */
  private async cancelCascade(tx: Prisma.TransactionClient, seller: User, order: OrderRow) {
    await this.stockLots.cancelForOrder(tx, order.id, "Order cancelled");
    const supplyId = order.request?.supplyId;
    if (supplyId) {
      const supply = await tx.supply.findUnique({
        where: { id: supplyId },
        include: { demand: { select: { productId: true, productName: true, unit: true } } },
      });
      if (supply && supply.status !== "CANCELLED" && supply.status !== "SUPPLIED") {
        await this.supplyDemand.applySupplyStatus(tx, supply.userId, supply, { status: "CANCELLED" });
        const cancelled = { type: "ORDER_CANCELLED", target: "DEMAND", targetId: supply.demandId } as const;
        await notify(tx, {
          ...cancelled,
          userId: supply.userId,
          actor: seller,
          product: supply.demand.productName,
          quantity: supply.quantity,
          unit: supply.demand.unit,
          date: supply.date,
        });
      }
    }
    for (const p of order.pieces.filter((p) => p.status === "PENDING" || p.status === "CONFIRMED")) {
      await tx.orderPiece.update({ where: { id: p.id }, data: { status: "CANCELLED" } });
      await this.tellSupplierOfPiece(tx, seller, order, p, "PART_CANCELLED");
      await this.cancelSupplierOrderForPiece(tx, p.id);
    }
    const piece = order.request?.piece;
    if (piece && (piece.status === "PENDING" || piece.status === "CONFIRMED")) {
      const p = await tx.orderPiece.update({ where: { id: piece.id }, data: { status: "CANCELLED" }, select: { orderId: true } });
      await this.feed.syncOrder(tx, p.orderId);
      await this.offers.syncForOrder(tx, p.orderId);
      // A supplier backing out of its part: the seller whose order it was on is told.
      const part = order.request!;
      const cancelled = { type: "PART_CANCELLED", target: "ORDER", targetId: p.orderId } as const;
      await notify(tx, { ...cancelled, userId: part.buyerId, actor: seller, ...factsOf(part) });
    }
  }

  /**
   * Tells the AgriSync supplier behind a piece what the seller did with it. Call before their own order for it is
   * cancelled: one they already cancelled themselves needs no telling.
   */
  private async tellSupplierOfPiece(
    tx: Prisma.TransactionClient,
    seller: User,
    order: OrderRow,
    piece: OrderRow["pieces"][number],
    type: "PART_CANCELLED" | "RECEIVED",
  ) {
    if (!piece.supplierUserId) return;
    const theirs = await tx.sellerOrder.findFirst({ where: { request: { pieceId: piece.id } }, select: { id: true, status: true } });
    if (theirs?.status === "CANCELLED") return;
    const terms = orderTerms(order);
    await notify(tx, {
      userId: piece.supplierUserId,
      type,
      target: "ORDER",
      targetId: theirs?.id,
      actor: seller,
      product: terms.productName,
      quantity: piece.quantity,
      unit: terms.unit,
      date: piece.date,
    });
  }

  /** The supplier's own order for a piece the seller cancelled or removed: cancelled too, its stock returned. */
  private async cancelSupplierOrderForPiece(tx: Prisma.TransactionClient, pieceId: string) {
    const sup = await tx.sellerOrder.findFirst({
      where: { request: { pieceId }, status: { in: ["IN_PROGRESS", "READY"] } },
      select: { id: true },
    });
    if (!sup) return;
    await lockRow(tx, "seller_orders", sup.id);
    await this.stockLots.cancelForOrder(tx, sup.id, "The seller cancelled this part of their order");
    await tx.sellerOrder.update({ where: { id: sup.id }, data: { status: "CANCELLED" } });
    await this.feed.syncOrder(tx, sup.id);
  }

  /**
   * Market orders: marks the buyer's supply SUPPLIED, dated the agreed day or today if that's still ahead. Off-market
   * orders have no buyer records to update.
   */
  private async deliver(tx: Prisma.TransactionClient, seller: User, order: OrderRow) {
    if (!order.request) return;
    const piece = order.request.piece;
    if (piece) {
      // A supplier delivering its piece of a seller's order: the seller confirms receipt on their side (into stock
      // or straight on to their buyer). Traceability: the seller's lot for the piece notes the supplier's lots.
      if (piece.status === "CANCELLED") throw new BadRequestException("The seller cancelled this part of their order.");
      const codes = [...new Set(order.stockAllocations.flatMap((a) => a.releases.map((r) => r.lotCode ?? r.lot?.code)).filter(Boolean))];
      if (codes.length) {
        await tx.orderPiece.update({ where: { id: piece.id }, data: { notes: `From supplier lots: ${codes.join(", ")}` } });
      }
      if (piece.status !== "RECEIVED") {
        const part = order.request;
        const delivered = { type: "DELIVERED", target: "ORDER", targetId: part.targetOrderId } as const;
        await notify(tx, { ...delivered, userId: part.buyerId, actor: seller, ...factsOf(part) });
      }
      return;
    }
    const supplyId = order.request.supplyId;
    const supply = supplyId
      ? await tx.supply.findUnique({
          where: { id: supplyId },
          include: { demand: { select: { productId: true, productName: true, unit: true } } },
        })
      : null;
    if (!supply) throw new BadRequestException("The buyer removed this supply from their records. Contact the buyer, then cancel the order.");
    if (supply.status === "CANCELLED") {
      throw new BadRequestException("The buyer cancelled this supply. Contact the buyer, then cancel the order.");
    }
    if (supply.status === "SUPPLIED") return; // The buyer already marked it delivered.
    const today = toIso(new Date());
    const agreed = toIso(order.request.date);
    await this.supplyDemand.applySupplyStatus(tx, supply.userId, supply, {
      status: "SUPPLIED",
      date: agreed > today ? today : agreed,
    });
    const delivered = { type: "DELIVERED", target: "DEMAND", targetId: supply.demandId } as const;
    await notify(tx, {
      ...delivered,
      userId: supply.userId,
      actor: seller,
      product: supply.demand.productName,
      quantity: supply.quantity,
      unit: supply.demand.unit,
      date: toDate(agreed > today ? today : agreed),
    });
    // Traceability: the buyer's new lot notes which of the seller's lots the stock came from (assigned, or the lot the
    // market post was made from).
    const postLot = order.request.offerRequest?.offer?.stockLot?.code;
    const codes = [
      ...new Set([...order.stockAllocations.flatMap((a) => a.releases.map((r) => r.lotCode ?? r.lot?.code)), postLot].filter(Boolean)),
    ];
    if (codes.length) {
      await tx.stockLot.updateMany({ where: { supplyId: supply.id, notes: null }, data: { notes: `From seller lots: ${codes.join(", ")}` } });
    }
  }

  // ---- Pieces ----

  async addPiece(seller: User, id: string, dto: CreateOrderPieceDto): Promise<OrderDto> {
    await this.find(seller, id);
    if (!isRealDate(dto.date)) throw new BadRequestException("Choose a valid date.");
    await this.prisma.$transaction(async (tx) => {
      // Locked so two pieces added at once can't both fit in what's left of the order.
      const order = await this.locked(tx, seller, id);
      this.checkEditable(order);
      this.checkCapacity(order, null, dto.quantity);
      await tx.orderPiece.create({
        data: {
          orderId: id,
          supplierName: dto.supplierName,
          supplierPhone: dto.supplierPhone || null,
          quantity: dto.quantity,
          unitPrice: dto.unitPrice ?? null,
          date: toDate(dto.date),
          notes: dto.notes || null,
        },
      });
      await this.feed.syncOrder(tx, id);
      await this.offers.syncForOrder(tx, id);
    });
    return this.get(seller, id);
  }

  async updatePiece(seller: User, id: string, pieceId: string, dto: UpdateOrderPieceDto): Promise<OrderDto> {
    await this.find(seller, id);
    if (dto.date !== undefined && !isRealDate(dto.date)) throw new BadRequestException("Choose a valid date.");
    const { date, supplierPhone, notes, ...fields } = dto;
    await this.prisma.$transaction(async (tx) => {
      const order = await this.locked(tx, seller, id);
      const piece = order.pieces.find((p) => p.id === pieceId);
      if (!piece) throw new NotFoundException("Piece not found.");
      this.checkEditable(order);
      const status = dto.status ?? piece.status;
      const quantityChanged = dto.quantity !== undefined && milli(dto.quantity) !== milli(piece.quantity.toNumber());
      // A piece received into stock is undone (back to not received, or cancelled) by taking its lot back out of stock.
      const undoStock = !!piece.stockLot && (status !== "RECEIVED" || quantityChanged);
      if (status !== "CANCELLED") this.checkCapacity(order, pieceId, dto.quantity ?? piece.quantity.toNumber(), undoStock);
      if (status === "CANCELLED" && piece.status !== "CANCELLED") {
        await this.tellSupplierOfPiece(tx, seller, order, piece, "PART_CANCELLED");
        await this.cancelSupplierOrderForPiece(tx, pieceId);
      }
      if (status === "RECEIVED" && piece.status !== "RECEIVED") {
        await this.tellSupplierOfPiece(tx, seller, order, piece, "RECEIVED");
      }
      if (undoStock) await this.undoReceivedIntoStock(tx, id, pieceId);
      await tx.orderPiece.update({
        where: { id: pieceId },
        data: {
          ...fields,
          ...(date !== undefined ? { date: toDate(date) } : {}),
          ...(supplierPhone !== undefined ? { supplierPhone: supplierPhone || null } : {}),
          ...(notes !== undefined ? { notes: notes || null } : {}),
        },
      });
      await this.feed.syncOrder(tx, id);
      await this.offers.syncForOrder(tx, id);
    });
    return this.get(seller, id);
  }

  async removePiece(seller: User, id: string, pieceId: string): Promise<OrderDto> {
    await this.find(seller, id);
    await this.prisma.$transaction(async (tx) => {
      const order = await this.locked(tx, seller, id);
      const piece = order.pieces.find((p) => p.id === pieceId);
      if (!piece) throw new NotFoundException("Piece not found.");
      this.checkEditable(order);
      if (piece.status !== "CANCELLED") await this.tellSupplierOfPiece(tx, seller, order, piece, "PART_CANCELLED");
      await this.cancelSupplierOrderForPiece(tx, pieceId);
      if (piece.stockLot) await this.undoReceivedIntoStock(tx, id, pieceId);
      await tx.orderPiece.delete({ where: { id: pieceId } });
      await this.feed.syncOrder(tx, id);
      await this.offers.syncForOrder(tx, id);
    });
    return this.get(seller, id);
  }

  /** Pieces can change only while the order is open and the buyer still expects it. */
  private checkEditable(order: OrderRow) {
    if (order.status === "DELIVERED") throw new BadRequestException("This order is delivered; its pieces can't change.");
    if (order.status === "CANCELLED") throw new BadRequestException("This order is cancelled; its pieces can't change.");
    if (buyerProblemOf(orderTerms(order))) {
      throw new BadRequestException("The buyer cancelled or removed this supply. Contact the buyer before sourcing more.");
    }
  }

  /**
   * Pieces and stock from the seller's lots can add up to the order quantity, no more. When a piece received into stock
   * is being undone, the stock assigned from its lot goes away too, so it doesn't count.
   */
  private checkCapacity(order: OrderRow, exceptPieceId: string | null, quantity: number, undoingStock = false) {
    let others = assignedMilli(order, exceptPieceId);
    if (undoingStock && exceptPieceId) {
      const lotId = order.pieces.find((p) => p.id === exceptPieceId)?.stockLot?.id;
      others -= order.stockAllocations
        .flatMap((a) => a.releases)
        .filter((r) => r.lotId === lotId)
        .reduce((n, r) => n + milli(r.quantity.toNumber()), 0);
    }
    const terms = orderTerms(order);
    const left = Math.max(0, milli(terms.quantity.toNumber()) - others);
    if (milli(quantity) > left) {
      throw new BadRequestException(
        `Only ${fromMilli(left)} ${terms.unit} of this order is left to assign; use that much or less.`,
      );
    }
  }

  /**
   * Undoes receiving a piece into stock: the stock its lot gave to this order goes back into the lot, then the lot is
   * removed. Refuses when stock from the lot was used any other way (another order, the market, waste).
   */
  private async undoReceivedIntoStock(tx: Prisma.TransactionClient, orderId: string, pieceId: string) {
    const lot = await tx.stockLot.findUnique({
      where: { pieceId },
      select: { releases: { where: { cancelledAt: null }, select: { allocationId: true, allocation: { select: { orderId: true } } } } },
    });
    if (!lot) return;
    const own = new Set<string>();
    for (const r of lot.releases) {
      if (r.allocationId && r.allocation?.orderId === orderId) own.add(r.allocationId);
    }
    if (own.size < new Set(lot.releases.map((r) => r.allocationId ?? "other")).size || lot.releases.some((r) => !r.allocationId)) {
      throw new BadRequestException(
        "Stock from this piece's lot was already used elsewhere (another order, the market or waste), so receiving it can't be undone.",
      );
    }
    for (const allocationId of own) await this.stockLots.cancelAllocation(tx, allocationId, "Piece receipt undone");
    await this.stockLots.removeForSource(tx, { pieceId });
  }
}
