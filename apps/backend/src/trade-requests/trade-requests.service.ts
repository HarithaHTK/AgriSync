import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma, User } from "../generated/prisma/client.js";
import { toDate, toIso } from "../consumption/consumption.rollup.js";
import { buyerProblemOf, orderTerms } from "../common/order-terms.js";
import { FeedService } from "../feed/feed.service.js";
import { OfferSyncService } from "../offers/offer-sync.service.js";
import { OrdersService } from "../orders/orders.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { milli } from "../supply-demand/demand.mapper.js";
import { TARGET_ORDER_INCLUDE, unassignedOf } from "../supply-requests/supply-requests.service.js";
import type { CreateTradeRequestDto, ListTradeRequestsQueryDto, TradeRequestDto, UpdateTradeRequestDto } from "./dto/trade-request.dto.js";

const INCLUDE = {
  trader: { select: { id: true, name: true, phone: true } },
  targetOrder: { include: { request: { select: { buyer: { select: { firstName: true, lastName: true } } } }, trader: { select: { name: true } } } },
  stockLot: { select: { code: true } },
} as const satisfies Prisma.TradeRequestInclude;
type Row = Prisma.TradeRequestGetPayload<{ include: typeof INCLUDE }>;

const isRealDate = (iso: string) => !Number.isNaN(toDate(iso).getTime()) && toIso(toDate(iso)) === iso;

const toDto = (r: Row): TradeRequestDto => ({
  id: r.id,
  direction: r.direction,
  trader: r.trader,
  product: r.productName,
  unit: r.unit,
  quantity: r.quantity.toNumber(),
  unitPrice: r.unitPrice?.toNumber() ?? null,
  date: toIso(r.date),
  notes: r.notes,
  status: r.status,
  rejectReason: r.rejectReason,
  decidedAt: r.decidedAt?.toISOString() ?? null,
  forStock: r.forStock,
  targetOrderId: r.targetOrderId,
  targetOrderBuyer: r.targetOrder
    ? r.targetOrder.request
      ? `${r.targetOrder.request.buyer.firstName} ${r.targetOrder.request.buyer.lastName}`.trim()
      : (r.targetOrder.trader?.name ?? null)
    : null,
  orderId: r.orderId,
  pieceId: r.pieceId,
  receivedAt: r.receivedAt?.toISOString() ?? null,
  lotCode: r.stockLot?.code ?? null,
  createdAt: r.createdAt.toISOString(),
});

/**
 * Off-market requests a seller tracks with their traders. The seller records the trader's answer: accepting a selling
 * request creates an off-market order; accepting a buying request adds a piece to the order it's for, or (for stock)
 * puts it under My stocks → Incoming. Every query is scoped to the seller.
 */
@Injectable()
export class TradeRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly feed: FeedService,
    private readonly offers: OfferSyncService,
  ) {}

  async list(seller: User, query: ListTradeRequestsQueryDto): Promise<TradeRequestDto[]> {
    const rows = await this.prisma.tradeRequest.findMany({
      where: { sellerId: seller.id, ...(query.direction ? { direction: query.direction } : {}) },
      include: INCLUDE,
      orderBy: { createdAt: "desc" },
    });
    return rows.map(toDto);
  }

  private async find(db: Prisma.TransactionClient, seller: User, id: string): Promise<Row> {
    const row = await db.tradeRequest.findFirst({ where: { id, sellerId: seller.id }, include: INCLUDE });
    if (!row) throw new NotFoundException("Request not found.");
    return row;
  }

  /** The order a buying request goes to: one of the seller's open orders, in the same unit, with room left. */
  private async targetOrder(db: Prisma.TransactionClient, seller: User, orderId: string, unit: string, quantity: number) {
    const order = await db.sellerOrder.findFirst({ where: { id: orderId, sellerId: seller.id }, include: TARGET_ORDER_INCLUDE });
    if (!order) throw new BadRequestException("Choose one of your orders.");
    if (order.status !== "IN_PROGRESS" && order.status !== "READY") {
      throw new BadRequestException(`This order is ${order.status.toLowerCase()}; it can't take suppliers.`);
    }
    const terms = orderTerms(order);
    if (buyerProblemOf(terms)) throw new BadRequestException("The buyer cancelled or removed this supply. Contact the buyer before sourcing more.");
    if (terms.unit !== unit) throw new BadRequestException(`That order is in ${terms.unit}. Use the same unit.`);
    const open = unassignedOf(order);
    if (milli(quantity) > milli(open)) {
      throw new BadRequestException(`Only ${open} ${terms.unit} of this order is left to assign; ask for that much or less.`);
    }
    return order;
  }

  /** Checks the fields that depend on each other (direction, price, purpose) and the trader. */
  private async check(
    db: Prisma.TransactionClient,
    seller: User,
    v: { direction: "SELL" | "BUY"; traderId: string; unit: string; quantity: number; unitPrice: number | null; date: string; forStock: boolean; targetOrderId: string | null },
  ) {
    if (!isRealDate(v.date)) throw new BadRequestException("Choose a valid date.");
    const trader = await db.trader.findFirst({ where: { id: v.traderId, ownerId: seller.id }, select: { id: true } });
    if (!trader) throw new BadRequestException("Choose one of your traders.");
    if (v.direction === "SELL") {
      if (v.unitPrice === null) throw new BadRequestException("Enter the unit price they'll pay.");
      if (v.forStock || v.targetOrderId) throw new BadRequestException("A selling request isn't for an order or your stock.");
      return;
    }
    if (v.forStock === !!v.targetOrderId) throw new BadRequestException("Choose whether it's for one of your orders or for your stock.");
    if (v.targetOrderId) await this.targetOrder(db, seller, v.targetOrderId, v.unit, v.quantity);
  }

  async create(seller: User, dto: CreateTradeRequestDto): Promise<TradeRequestDto> {
    const v = {
      direction: dto.direction,
      traderId: dto.traderId,
      unit: dto.unit,
      quantity: dto.quantity,
      unitPrice: dto.unitPrice ?? null,
      date: dto.date,
      forStock: dto.direction === "BUY" && !!dto.forStock,
      targetOrderId: dto.direction === "BUY" ? (dto.targetOrderId ?? null) : null,
    };
    await this.check(this.prisma, seller, v);
    const row = await this.prisma.tradeRequest.create({
      data: {
        sellerId: seller.id,
        traderId: v.traderId,
        direction: v.direction,
        productName: dto.product,
        unit: v.unit,
        quantity: v.quantity,
        unitPrice: v.unitPrice,
        date: toDate(v.date),
        notes: dto.notes ?? null,
        forStock: v.forStock,
        targetOrderId: v.targetOrderId,
      },
      include: INCLUDE,
    });
    return toDto(row);
  }

  async update(seller: User, id: string, dto: UpdateTradeRequestDto): Promise<TradeRequestDto> {
    const r = await this.find(this.prisma, seller, id);
    if (r.status !== "PENDING") throw new BadRequestException("Only pending requests can be edited.");
    const forStock = dto.targetOrderId ? false : (dto.forStock ?? r.forStock);
    const v = {
      direction: r.direction,
      traderId: dto.traderId ?? r.traderId,
      unit: dto.unit ?? r.unit,
      quantity: dto.quantity ?? r.quantity.toNumber(),
      unitPrice: dto.unitPrice !== undefined ? dto.unitPrice : (r.unitPrice?.toNumber() ?? null),
      date: dto.date ?? toIso(r.date),
      forStock: r.direction === "BUY" && forStock,
      targetOrderId: r.direction === "BUY" && !forStock ? (dto.targetOrderId ?? r.targetOrderId) : null,
    };
    await this.check(this.prisma, seller, v);
    const row = await this.prisma.tradeRequest.update({
      where: { id },
      data: {
        traderId: v.traderId,
        ...(dto.product !== undefined ? { productName: dto.product } : {}),
        unit: v.unit,
        quantity: v.quantity,
        unitPrice: v.unitPrice,
        date: toDate(v.date),
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        forStock: v.forStock,
        targetOrderId: v.targetOrderId,
      },
      include: INCLUDE,
    });
    return toDto(row);
  }

  /**
   * Records that the trader agreed. SELL: creates the off-market order. BUY for an order: adds a confirmed piece from
   * the trader (within what the order still needs). BUY for stock: it now waits under Incoming.
   */
  async accept(seller: User, id: string): Promise<TradeRequestDto> {
    return this.prisma.$transaction(async (tx) => {
      const r = await this.find(tx, seller, id);
      const { count } = await tx.tradeRequest.updateMany({ where: { id, status: "PENDING" }, data: { status: "ACCEPTED", decidedAt: new Date() } });
      if (count === 0) throw new ConflictException("This request was already decided.");

      if (r.direction === "SELL") {
        const orderId = await this.orders.createManual(tx, seller, {
          traderId: r.traderId,
          productName: r.productName,
          unit: r.unit,
          quantity: r.quantity,
          unitPrice: r.unitPrice ?? 0,
          date: toIso(r.date),
          notes: r.notes,
        });
        await tx.tradeRequest.update({ where: { id }, data: { orderId } });
      } else if (r.targetOrderId) {
        const order = await this.targetOrder(tx, seller, r.targetOrderId, r.unit, r.quantity.toNumber());
        const piece = await tx.orderPiece.create({
          data: {
            orderId: order.id,
            traderId: r.traderId,
            supplierName: r.trader.name,
            supplierPhone: r.trader.phone,
            quantity: r.quantity,
            unitPrice: r.unitPrice,
            date: r.date,
            notes: r.notes,
            status: "CONFIRMED",
          },
        });
        await tx.tradeRequest.update({ where: { id }, data: { pieceId: piece.id } });
        await this.feed.syncOrder(tx, order.id);
        await this.offers.syncForOrder(tx, order.id);
      }
      return toDto(await this.find(tx, seller, id));
    });
  }

  /** The trader declined (REJECTED) or the seller withdrew it (WITHDRAWN). Pending requests only. */
  async close(seller: User, id: string, status: "REJECTED" | "WITHDRAWN", reason: string | null = null): Promise<TradeRequestDto> {
    await this.find(this.prisma, seller, id);
    const { count } = await this.prisma.tradeRequest.updateMany({
      where: { id, status: "PENDING" },
      data: { status, decidedAt: new Date(), ...(status === "REJECTED" ? { rejectReason: reason } : {}) },
    });
    if (count === 0) throw new ConflictException("This request was already decided.");
    return toDto(await this.find(this.prisma, seller, id));
  }
}
