import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma, User } from "../generated/prisma/client.js";
import { toDate, toIso } from "../consumption/consumption.rollup.js";
import { buyerProblemOf, orderTerms } from "../common/order-terms.js";
import { FeedService } from "../feed/feed.service.js";
import { OfferSyncService } from "../offers/offer-sync.service.js";
import { OrdersService } from "../orders/orders.service.js";
import { SupplyDemandService } from "../supply-demand/supply-demand.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { milli } from "../supply-demand/demand.mapper.js";
import { TARGET_ORDER_INCLUDE, unassignedOf } from "../supply-requests/supply-requests.service.js";
import type {
  CreateTradeRequestDto,
  LinkRequestDto,
  ListTradeRequestsQueryDto,
  ReceivedTradeRequestDto,
  TradeRequestDto,
  UpdateTradeRequestDto,
} from "./dto/trade-request.dto.js";
import { notify } from "../notifications/notify.js";

const INCLUDE = {
  trader: { select: { id: true, name: true, phone: true, userId: true } },
  targetOrder: { include: { request: { select: { buyer: { select: { firstName: true, lastName: true } } } }, trader: { select: { name: true } } } },
  stockLot: { select: { code: true } },
  demand: { select: { productName: true, period: true, periodStart: true } },
  supply: { select: { status: true } },
} as const satisfies Prisma.TradeRequestInclude;
type Row = Prisma.TradeRequestGetPayload<{ include: typeof INCLUDE }>;

const isRealDate = (iso: string) => !Number.isNaN(toDate(iso).getTime()) && toIso(toDate(iso)) === iso;

const toDto = (r: Row): TradeRequestDto => ({
  id: r.id,
  direction: r.direction,
  trader: { id: r.trader.id, name: r.trader.name, phone: r.trader.phone },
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
  demandId: r.demandId,
  portionId: r.portionId,
  demandLabel: r.demand ? `${r.demand.productName} · ${r.demand.period.toLowerCase()} from ${toIso(r.demand.periodStart)}` : null,
  supplyId: r.supplyId,
  fromSupply: r.fromSupply,
  traderOnAgriSync: !!r.trader.userId,
  supplyStatus: r.supply?.status ?? null,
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
    private readonly supplyDemand: SupplyDemandService,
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
    v: {
      direction: "SELL" | "BUY";
      traderId: string;
      unit: string;
      quantity: number;
      unitPrice: number | null;
      date: string;
      forStock: boolean;
      targetOrderId: string | null;
      demandId: string | null;
      portionId: string | null;
    },
  ) {
    if (!isRealDate(v.date)) throw new BadRequestException("Choose a valid date.");
    const trader = await db.trader.findFirst({ where: { id: v.traderId, ownerId: seller.id }, select: { id: true } });
    if (!trader) throw new BadRequestException("Choose one of your traders.");
    if (v.direction === "SELL") {
      if (v.unitPrice === null) throw new BadRequestException("Enter the unit price they'll pay.");
      if (v.forStock || v.targetOrderId || v.demandId) throw new BadRequestException("A selling request isn't for an order, a demand or your stock.");
      return;
    }
    // Buyers buy only for their demands: accepted, it becomes a supply on the demand.
    if (seller.role === "BUYER" && (v.forStock || v.targetOrderId || !v.demandId)) {
      throw new BadRequestException("Choose which of your demands it's for.");
    }
    if ([v.forStock, !!v.targetOrderId, !!v.demandId].filter(Boolean).length !== 1) {
      throw new BadRequestException("Choose whether it's for one of your orders, one of your stock demands, or your stock.");
    }
    if (v.targetOrderId) await this.targetOrder(db, seller, v.targetOrderId, v.unit, v.quantity);
    if (v.demandId) await this.supplyDemand.checkDemandTarget(db, seller.id, { demandId: v.demandId, portionId: v.portionId, unit: v.unit, quantity: v.quantity });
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
      demandId: dto.direction === "BUY" ? (dto.demandId ?? null) : null,
      portionId: dto.direction === "BUY" ? (dto.portionId ?? null) : null,
    };
    await this.check(this.prisma, seller, v);
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.tradeRequest.create({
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
        demandId: v.demandId,
        portionId: v.portionId,
      },
      include: INCLUDE,
      });
      // A trader who's on AgriSync answers it themselves: tell them it's waiting in My requests.
      if (created.trader.userId) {
        await notify(tx, {
          userId: created.trader.userId,
          type: "SUPPLY_REQUEST_RECEIVED",
          actor: seller,
          product: created.productName,
          quantity: created.quantity,
          unit: created.unit,
          date: created.date,
        });
      }
      return created;
    });
    return toDto(row);
  }

  async update(seller: User, id: string, dto: UpdateTradeRequestDto): Promise<TradeRequestDto> {
    const r = await this.find(this.prisma, seller, id);
    if (r.status !== "PENDING") throw new BadRequestException("Only pending requests can be edited.");
    if (r.fromSupply && r.supplyId) return this.updateFromSupply(seller, r, dto);
    // A new target replaces the old one: an order, a demand, or stock.
    const retarget = dto.targetOrderId !== undefined || dto.demandId !== undefined || dto.forStock !== undefined;
    const forStock = retarget ? !!dto.forStock && !dto.targetOrderId && !dto.demandId : r.forStock;
    const targetOrderId = retarget ? (dto.targetOrderId ?? null) : r.targetOrderId;
    const demandId = retarget ? (dto.demandId ?? null) : r.demandId;
    const portionId = retarget ? (dto.portionId ?? null) : (dto.portionId ?? r.portionId);
    const v = {
      direction: r.direction,
      traderId: dto.traderId ?? r.traderId,
      unit: dto.unit ?? r.unit,
      quantity: dto.quantity ?? r.quantity.toNumber(),
      unitPrice: dto.unitPrice !== undefined ? dto.unitPrice : (r.unitPrice?.toNumber() ?? null),
      date: dto.date ?? toIso(r.date),
      forStock: r.direction === "BUY" && forStock,
      targetOrderId: r.direction === "BUY" ? targetOrderId : null,
      demandId: r.direction === "BUY" ? demandId : null,
      portionId: r.direction === "BUY" && demandId ? portionId : null,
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
        demandId: v.demandId,
        portionId: v.portionId,
      },
      include: INCLUDE,
    });
    return toDto(row);
  }

  /**
   * A Manual request (added as a supply): its demand stays; the rest is changed on the supply too, which keeps the
   * request in step.
   */
  private async updateFromSupply(seller: User, r: Row, dto: UpdateTradeRequestDto): Promise<TradeRequestDto> {
    if (dto.targetOrderId || dto.forStock || (dto.demandId !== undefined && dto.demandId !== r.demandId) || (dto.unit !== undefined && dto.unit !== r.unit)) {
      throw new BadRequestException("This request was added as a supply on that demand. Change the supply, or delete it and add another.");
    }
    const trader = dto.traderId
      ? await this.prisma.trader.findFirst({ where: { id: dto.traderId, ownerId: seller.id }, select: { id: true, name: true } })
      : null;
    if (dto.traderId && !trader) throw new BadRequestException("Choose one of your traders.");
    await this.supplyDemand.updateSupply(seller, r.supplyId!, {
      ...(dto.quantity !== undefined ? { quantity: dto.quantity } : {}),
      ...(dto.unitPrice !== undefined ? { unitPrice: dto.unitPrice } : {}),
      ...(dto.date !== undefined ? { date: dto.date } : {}),
      ...(dto.notes !== undefined ? { notes: dto.notes ?? "" } : {}),
      ...(dto.portionId !== undefined ? { portionId: dto.portionId } : {}),
      ...(trader ? { traderId: trader.id, supplierName: trader.name } : {}),
    });
    if (dto.product !== undefined) await this.prisma.tradeRequest.update({ where: { id: r.id }, data: { productName: dto.product } });
    return toDto(await this.find(this.prisma, seller, r.id));
  }

  /** The supply a Manual request was added as, as applySupplyStatus wants it. */
  private supplyOf(tx: Prisma.TransactionClient, supplyId: string) {
    return tx.supply.findUniqueOrThrow({ where: { id: supplyId }, include: { demand: { select: { productId: true, productName: true, unit: true } } } });
  }

  /**
   * Records that the trader agreed. SELL: creates the off-market order. BUY for an order: adds a confirmed piece from
   * the trader (within what the order still needs). BUY for stock: it now waits under Incoming.
   */
  async accept(seller: User, id: string, byTrader = false): Promise<TradeRequestDto> {
    return this.prisma.$transaction(async (tx) => {
      const r = await this.find(tx, seller, id);
      if (r.trader.userId && !byTrader) throw new BadRequestException(`${r.trader.name} is on AgriSync and answers this request there.`);
      const { count } = await tx.tradeRequest.updateMany({ where: { id, status: "PENDING" }, data: { status: "ACCEPTED", decidedAt: new Date() } });
      if (count === 0) throw new ConflictException("This request was already decided.");

      if (r.fromSupply && r.supplyId) {
        // Added as a supply: agreeing moves that supply to Agreed (which keeps this request Accepted).
        await this.supplyDemand.applySupplyStatus(tx, seller.id, await this.supplyOf(tx, r.supplyId), { status: "AGREED" });
      } else if (r.direction === "SELL") {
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
      } else if (r.demandId) {
        const supplyId = await this.supplyDemand.createLinkedSupply(tx, seller.id, {
          demandId: r.demandId,
          portionId: r.portionId,
          supplierName: r.trader.name,
          traderId: r.traderId,
          date: r.date,
          quantity: r.quantity,
          unitPrice: r.unitPrice,
          notes: r.notes,
        });
        await tx.tradeRequest.update({ where: { id }, data: { supplyId } });
      }
      return toDto(await this.find(tx, seller, id));
    });
  }

  /**
   * Links an accepted purchase for stock that hasn't been received yet to one of the seller's orders (a confirmed piece
   * from the trader) or stock demands (a pending supply from them). It's then no longer a purchase for stock.
   */
  async link(seller: User, id: string, dto: LinkRequestDto): Promise<TradeRequestDto> {
    if (!!dto.orderId === !!dto.demandId) throw new BadRequestException("Choose one of your orders or one of your demands.");
    return this.prisma.$transaction(async (tx) => {
      const r = await this.find(tx, seller, id);
      if (r.direction !== "BUY" || r.status !== "ACCEPTED" || !r.forStock) {
        throw new BadRequestException("Only accepted purchases for your stock can be linked. Edit a pending request instead.");
      }
      if (r.receivedAt) throw new BadRequestException("It's already in your stock. Assign its batch to the order from stock instead.");
      const { count } = await tx.tradeRequest.updateMany({ where: { id, forStock: true, receivedAt: null }, data: { forStock: false } });
      if (count === 0) throw new ConflictException("This request changed meanwhile. Reload and try again.");
      if (dto.orderId) {
        const order = await this.targetOrder(tx, seller, dto.orderId, r.unit, r.quantity.toNumber());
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
        await tx.tradeRequest.update({ where: { id }, data: { targetOrderId: order.id, pieceId: piece.id } });
        await this.feed.syncOrder(tx, order.id);
        await this.offers.syncForOrder(tx, order.id);
      } else {
        const supplyId = await this.supplyDemand.createLinkedSupply(tx, seller.id, {
          demandId: dto.demandId!,
          portionId: dto.portionId ?? null,
          supplierName: r.trader.name,
          traderId: r.traderId,
          date: r.date,
          quantity: r.quantity,
          unitPrice: r.unitPrice,
          notes: r.notes,
        });
        await tx.tradeRequest.update({ where: { id }, data: { demandId: dto.demandId!, portionId: dto.portionId ?? null, supplyId } });
      }
      return toDto(await this.find(tx, seller, id));
    });
  }

  /**
   * The trader declined (REJECTED) or the seller withdrew it (WITHDRAWN). Pending requests only. A Manual request's
   * supply is cancelled too.
   */
  async close(seller: User, id: string, status: "REJECTED" | "WITHDRAWN", reason: string | null = null, byTrader = false): Promise<TradeRequestDto> {
    return this.prisma.$transaction(async (tx) => {
      const r = await this.find(tx, seller, id);
      if (r.status !== "PENDING") throw new ConflictException("This request was already decided.");
      if (status === "REJECTED" && r.trader.userId && !byTrader) {
        throw new BadRequestException(`${r.trader.name} is on AgriSync and answers this request there.`);
      }
      if (r.fromSupply && r.supplyId) {
        await this.supplyDemand.applySupplyStatus(tx, seller.id, await this.supplyOf(tx, r.supplyId), { status: "CANCELLED" });
      }
      // Set after the supply, which marks it Cancelled: the answer recorded here is more precise.
      const { count } = await tx.tradeRequest.updateMany({
        where: { id, status: { in: ["PENDING", "CANCELLED"] } },
        data: { status, decidedAt: new Date(), ...(status === "REJECTED" ? { rejectReason: reason } : {}) },
      });
      if (count === 0) throw new ConflictException("This request was already decided.");
      return toDto(await this.find(tx, seller, id));
    });
  }

  // ---- Requests others sent you (you're their trader on AgriSync) ----

  /** Manual requests where you are the trader, newest first, from your side (their SELL is your buying). */
  async listReceived(user: User): Promise<ReceivedTradeRequestDto[]> {
    const rows = await this.prisma.tradeRequest.findMany({
      where: { trader: { userId: user.id } },
      orderBy: { createdAt: "desc" },
      include: { seller: { select: { id: true, firstName: true, lastName: true, role: true } } },
    });
    return rows.map((r) => ({
      id: r.id,
      from: r.seller,
      side: r.direction === "SELL" ? ("BUYING" as const) : ("SELLING" as const),
      product: r.productName,
      unit: r.unit,
      quantity: r.quantity.toNumber(),
      unitPrice: r.unitPrice?.toNumber() ?? null,
      date: toIso(r.date),
      notes: r.notes,
      status: r.status,
      rejectReason: r.rejectReason,
      decidedAt: r.decidedAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  /** The sender of a pending request sent to you, or 404 when it isn't yours to answer. */
  private async senderOf(user: User, id: string): Promise<User> {
    const r = await this.prisma.tradeRequest.findFirst({ where: { id, trader: { userId: user.id } }, include: { seller: true } });
    if (!r) throw new NotFoundException("Request not found.");
    return r.seller;
  }

  /** You agree to a request sent to you: it continues exactly as if the sender recorded your answer. */
  async acceptReceived(user: User, id: string): Promise<ReceivedTradeRequestDto> {
    const sender = await this.senderOf(user, id);
    await this.accept(sender, id, true);
    return (await this.listReceived(user)).find((r) => r.id === id)!;
  }

  async rejectReceived(user: User, id: string, reason: string | null): Promise<ReceivedTradeRequestDto> {
    const sender = await this.senderOf(user, id);
    await this.close(sender, id, "REJECTED", reason, true);
    return (await this.listReceived(user)).find((r) => r.id === id)!;
  }
}
