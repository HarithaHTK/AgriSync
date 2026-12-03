import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma, User } from "../generated/prisma/client.js";
import { periodEnd, toDate, toIso } from "../consumption/consumption.rollup.js";
import { FeedService } from "../feed/feed.service.js";
import { OfferSyncService } from "../offers/offer-sync.service.js";
import { normalizeVisibleTo } from "../common/visible-to.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { fromMilli, milli } from "../supply-demand/demand.mapper.js";
import { SupplyDemandService } from "../supply-demand/supply-demand.service.js";
import type { CreateOrderPieceDto, OrderDto, OrderPieceDto, UpdateOrderDto, UpdateOrderPieceDto } from "./dto/order.dto.js";

const ORDER_INCLUDE = {
  request: {
    include: {
      buyer: { select: { firstName: true, lastName: true, email: true } },
      supply: { select: { status: true } },
    },
  },
  pieces: { orderBy: [{ date: "asc" }, { createdAt: "asc" }] },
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
  createdAt: p.createdAt.toISOString(),
});

function toOrderDto(o: OrderRow): OrderDto {
  const r = o.request;
  const quantity = r.quantity.toNumber();
  const unitPrice = r.unitPrice.toNumber();
  const active = o.pieces.filter((p) => p.status !== "CANCELLED");
  const assigned = active.reduce((n, p) => n + milli(p.quantity.toNumber()), 0);
  const received = active.filter((p) => p.status === "RECEIVED").reduce((n, p) => n + milli(p.quantity.toNumber()), 0);
  const cost = money(active.reduce((n, p) => n + (p.unitPrice ? p.quantity.toNumber() * p.unitPrice.toNumber() : 0), 0));
  const revenue = money(quantity * unitPrice);
  const start = toIso(r.periodStart);
  return {
    id: o.id,
    imported: o.imported,
    requestId: o.requestId,
    status: o.status,
    notes: o.notes,
    buyer: { firstName: r.buyer.firstName, lastName: r.buyer.lastName, email: r.buyer.email },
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
    pieces: o.pieces.map(toPieceDto),
    assigned: fromMilli(assigned),
    received: fromMilli(received),
    unassigned: fromMilli(Math.max(0, milli(quantity) - assigned)),
    revenue,
    cost,
    margin: money(revenue - cost),
    costIncomplete: active.some((p) => p.unitPrice === null),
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
  ) {}

  async list(seller: User): Promise<OrderDto[]> {
    const rows = await this.prisma.sellerOrder.findMany({
      where: { sellerId: seller.id },
      orderBy: { createdAt: "desc" },
      include: ORDER_INCLUDE,
    });
    return rows.map(toOrderDto);
  }

  async get(seller: User, id: string): Promise<OrderDto> {
    return toOrderDto(await this.find(seller, id));
  }

  /** `forChange`: uploaded history is read-only. */
  private async find(seller: User, id: string, forChange = false): Promise<OrderRow> {
    const row = await this.prisma.sellerOrder.findFirst({ where: { id, sellerId: seller.id }, include: ORDER_INCLUDE });
    if (!row) throw new NotFoundException("Order not found.");
    if (forChange && row.imported) throw new BadRequestException("This order is uploaded history; it can't be changed.");
    return row;
  }

  /** Changes status and/or notes. DELIVERED marks the buyer's supply SUPPLIED in the same transaction. */
  async update(seller: User, id: string, dto: UpdateOrderDto): Promise<OrderDto> {
    const order = await this.find(seller, id, true);
    const status = dto.status;
    if (status && status !== order.status) {
      if (order.status === "DELIVERED") throw new BadRequestException("This order is already delivered.");
      if (order.status === "CANCELLED") throw new BadRequestException("This order is cancelled.");
    }

    await this.prisma.$transaction(async (tx) => {
      if (status === "DELIVERED" && order.status !== "DELIVERED") await this.deliver(tx, order);
      await tx.sellerOrder.update({
        where: { id },
        data: {
          ...(status ? { status } : {}),
          ...(status === "DELIVERED" && order.status !== "DELIVERED" ? { deliveredAt: new Date() } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes || null } : {}),
        },
      });
      await this.feed.syncOrder(tx, id);
      await this.offers.syncForOrder(tx, id);
    });
    return this.get(seller, id);
  }

  /** Marks the buyer's supply SUPPLIED, dated the agreed day or today if that's still ahead. */
  private async deliver(tx: Prisma.TransactionClient, order: OrderRow) {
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
  }

  // ---- Pieces ----

  async addPiece(seller: User, id: string, dto: CreateOrderPieceDto): Promise<OrderDto> {
    const order = await this.find(seller, id, true);
    this.checkEditable(order);
    if (!isRealDate(dto.date)) throw new BadRequestException("Choose a valid date.");
    this.checkCapacity(order, null, dto.quantity);
    await this.prisma.$transaction(async (tx) => {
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
    const order = await this.find(seller, id, true);
    const piece = order.pieces.find((p) => p.id === pieceId);
    if (!piece) throw new NotFoundException("Piece not found.");
    this.checkEditable(order);
    if (dto.date !== undefined && !isRealDate(dto.date)) throw new BadRequestException("Choose a valid date.");

    const status = dto.status ?? piece.status;
    if (status !== "CANCELLED") this.checkCapacity(order, pieceId, dto.quantity ?? piece.quantity.toNumber());

    const { date, supplierPhone, notes, ...fields } = dto;
    await this.prisma.$transaction(async (tx) => {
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
    const order = await this.find(seller, id, true);
    if (!order.pieces.some((p) => p.id === pieceId)) throw new NotFoundException("Piece not found.");
    this.checkEditable(order);
    await this.prisma.$transaction(async (tx) => {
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
    const supply = order.request.supply;
    if (!supply || supply.status === "CANCELLED") {
      throw new BadRequestException("The buyer cancelled or removed this supply. Contact the buyer before sourcing more.");
    }
  }

  /** Pieces that aren't cancelled can add up to the order quantity, no more. */
  private checkCapacity(order: OrderRow, exceptPieceId: string | null, quantity: number) {
    const others = order.pieces
      .filter((p) => p.id !== exceptPieceId && p.status !== "CANCELLED")
      .reduce((n, p) => n + milli(p.quantity.toNumber()), 0);
    const left = Math.max(0, milli(order.request.quantity.toNumber()) - others);
    if (milli(quantity) > left) {
      throw new BadRequestException(
        `Only ${fromMilli(left)} ${order.request.unit} of this order is left to assign; use that much or less.`,
      );
    }
  }
}
