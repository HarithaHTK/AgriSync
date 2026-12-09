import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { lockRow } from "../common/lock.js";
import { buyerProblemOf, ORDER_TERMS_INCLUDE, orderTerms, type WithTerms } from "../common/order-terms.js";
import { assignedMilli, ORDER_STOCK_INCLUDE, PIECE_FILL_SELECT } from "../common/order-fill.js";
import type { Prisma, User } from "../generated/prisma/client.js";
import { factsOf, notify } from "../notifications/notify.js";
import { periodEnd, toDate, toIso } from "../consumption/consumption.rollup.js";
import { canRequestOn, FeedService } from "../feed/feed.service.js";
import type { FeedPostPortionDto } from "../feed/dto/feed.dto.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { DEMAND_INCLUDE, fromMilli, milli, toDemandDto } from "../supply-demand/demand.mapper.js";
import type { DemandDto } from "../supply-demand/dto/demand.dto.js";
import type { SendSupplyRequestDto, SupplyRequestDto } from "./dto/supply-request.dto.js";

export const REQUEST_INCLUDE = {
  seller: { select: { firstName: true, lastName: true, role: true } },
  buyer: { select: { firstName: true, lastName: true, role: true } },
  piece: { select: { status: true } },
  post: { select: { status: true } },
  order: { select: { id: true } },
  offerRequest: { select: { offerId: true } },
} as const satisfies Prisma.SupplyRequestInclude;
export type RequestRow = Prisma.SupplyRequestGetPayload<{ include: typeof REQUEST_INCLUDE }>;

export const isRealDate = (iso: string) => !Number.isNaN(toDate(iso).getTime()) && toIso(toDate(iso)) === iso;
export const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`;

/** What the demand (or one portion) still has no supplier for, counting PENDING supplies: quantity − committed. */
export function notArrangedOf(d: DemandDto, portionId: string | null): number {
  const target = portionId ? d.portions.find((p) => p.id === portionId) : d;
  return target?.notArranged ?? 0;
}

function toDto(r: RequestRow, overCommits = false): SupplyRequestDto {
  const start = toIso(r.periodStart);
  return {
    id: r.id,
    status: r.status,
    sellerId: r.sellerId,
    seller: { firstName: r.seller.firstName, lastName: r.seller.lastName },
    requesterRole: r.seller.role === "SUPPLIER" ? "SUPPLIER" : r.seller.role === "BUYER" ? "BUYER" : "SELLER",
    buyer: { firstName: r.buyer.firstName, lastName: r.buyer.lastName },
    recipientRole: r.buyer.role === "SUPPLIER" ? "SUPPLIER" : r.targetOrderId || r.buyer.role === "SELLER" ? "SELLER" : "BUYER",
    targetOrderId: r.targetOrderId,
    pieceId: r.pieceId,
    pieceStatus: r.piece?.status ?? null,
    postId: r.postId,
    postStatus: r.post?.status ?? null,
    demandId: r.demandId,
    portionId: r.portionId,
    portionDueDate: r.portionDueDate ? toIso(r.portionDueDate) : null,
    product: r.productName,
    unit: r.unit,
    period: r.period,
    periodStart: start,
    periodEnd: periodEnd(r.period, start),
    quantity: r.quantity.toNumber(),
    unitPrice: r.unitPrice.toNumber(),
    date: toIso(r.date),
    notes: r.notes,
    rejectReason: r.rejectReason,
    supplyId: r.supplyId,
    orderId: r.order?.id ?? null,
    offerId: r.offerRequest?.offerId ?? null,
    overCommits,
    decidedAt: r.decidedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  };
}

/** What an order still has nothing assigned for (pieces that aren't cancelled and stock from the seller's lots count). */
export function unassignedOf(
  order: WithTerms & { pieces: { quantity: Prisma.Decimal; status: string }[]; stockAllocations?: { covered: Prisma.Decimal }[] },
): number {
  return fromMilli(Math.max(0, milli(orderTerms(order).quantity.toNumber()) - assignedMilli(order)));
}

export const TARGET_ORDER_INCLUDE = {
  ...ORDER_TERMS_INCLUDE,
  pieces: { select: PIECE_FILL_SELECT },
  ...ORDER_STOCK_INCLUDE,
} as const satisfies Prisma.SellerOrderInclude;

/**
 * Sellers and suppliers request to supply part of a feed post. On a buyer's demand the request stays apart from the
 * buyer's supplies until the buyer accepts it, which adds a PENDING supply and an order for the requester. On a
 * seller's order post, the seller accepting it adds a confirmed piece from that supplier to the order.
 */
@Injectable()
export class SupplyRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly feed: FeedService,
  ) {}

  // ---- Requester (seller or supplier) ----

  async send(seller: User, dto: SendSupplyRequestDto): Promise<SupplyRequestDto> {
    const post = await this.prisma.feedPost.findUnique({
      where: { id: dto.postId },
      include: { demand: { select: { id: true, fulfillment: true } } },
    });
    if (!post || !canRequestOn(seller.role, post.visibleTo, post.orderId ? "ORDER" : "DEMAND") || post.userId === seller.id) {
      throw new BadRequestException("This post is no longer on the market.");
    }
    if (post.orderId) return this.sendForOrder(seller, post, dto);
    if (!post.demand) throw new BadRequestException("This post is no longer on the market.");
    if (post.status !== "OPEN") throw new BadRequestException("This post is closed; the buyer doesn't need more supply.");
    const demand = post.demand;

    // Portion: required for portioned demands, not allowed otherwise. Remaining comes from the (synced) post.
    const portions = (post.portions as unknown as FeedPostPortionDto[]) ?? [];
    let portion: FeedPostPortionDto | undefined;
    if (demand.fulfillment === "PORTIONS") {
      if (!dto.portionId) throw new BadRequestException("Choose which portion you'd supply.");
      portion = portions.find((p) => p.id === dto.portionId);
      if (!portion) throw new BadRequestException("Choose one of the post's portions.");
    } else if (dto.portionId) {
      throw new BadRequestException("This demand isn't split into portions.");
    }

    // Any day: the seller proposes it (it defaults to the portion's day) and the buyer decides.
    if (!isRealDate(dto.date)) throw new BadRequestException("Choose a valid delivery date.");

    const remaining = portion ? portion.remaining : post.remaining.toNumber();
    if (milli(dto.quantity) > milli(remaining)) {
      throw new BadRequestException(
        `${portion ? "This portion" : "The buyer"} still needs ${remaining} ${post.unit}; request that much or less.`,
      );
    }

    const duplicate = await this.prisma.supplyRequest.findFirst({
      where: { sellerId: seller.id, postId: post.id, portionId: portion?.id ?? null, status: "PENDING" },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException("You already have a pending request for this. Withdraw it first to send a new one.");
    }

    const created = await this.createAndTell(seller, {
        sellerId: seller.id,
        buyerId: post.userId,
        postId: post.id,
        demandId: demand.id,
        portionId: portion?.id ?? null,
        portionDueDate: portion ? toDate(portion.dueDate) : null,
        productName: post.productName,
        unit: post.unit,
        period: post.period,
        periodStart: post.periodStart,
        quantity: dto.quantity,
        unitPrice: dto.unitPrice,
        date: toDate(dto.date),
        notes: dto.notes || null,
      });
    return toDto(created);
  }

  /** A supplier's request on a seller's order post: no portions, capped at what no piece covers yet. */
  private async sendForOrder(
    supplier: User,
    post: Prisma.FeedPostGetPayload<object>,
    dto: SendSupplyRequestDto,
  ): Promise<SupplyRequestDto> {
    if (post.status !== "OPEN") throw new BadRequestException("This post is closed; the seller doesn't need more supply.");
    if (dto.portionId) throw new BadRequestException("This order isn't split into portions.");
    if (!isRealDate(dto.date)) throw new BadRequestException("Choose a valid delivery date.");
    const remaining = post.remaining.toNumber();
    if (milli(dto.quantity) > milli(remaining)) {
      throw new BadRequestException(`The seller still needs ${remaining} ${post.unit}; request that much or less.`);
    }
    const duplicate = await this.prisma.supplyRequest.findFirst({
      where: { sellerId: supplier.id, postId: post.id, status: "PENDING" },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException("You already have a pending request for this. Withdraw it first to send a new one.");
    }
    const created = await this.createAndTell(supplier, {
        sellerId: supplier.id,
        buyerId: post.userId,
        postId: post.id,
        targetOrderId: post.orderId,
        productName: post.productName,
        unit: post.unit,
        period: post.period,
        periodStart: post.periodStart,
        quantity: dto.quantity,
        unitPrice: dto.unitPrice,
        date: toDate(dto.date),
        notes: dto.notes || null,
      });
    return toDto(created);
  }

  async listMine(seller: User): Promise<SupplyRequestDto[]> {
    const rows = await this.prisma.supplyRequest.findMany({
      where: { sellerId: seller.id },
      orderBy: { createdAt: "desc" },
      include: REQUEST_INCLUDE,
    });
    return rows.map((r) => toDto(r));
  }

  private createAndTell(requester: User, data: Prisma.SupplyRequestUncheckedCreateInput): Promise<RequestRow> {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.supplyRequest.create({ data, include: REQUEST_INCLUDE });
      const received = { type: "SUPPLY_REQUEST_RECEIVED", target: "REQUEST_RECEIVED" } as const;
      await notify(tx, { ...received, userId: row.buyerId, targetId: row.id, actor: requester, ...factsOf(row) });
      return row;
    });
  }

  async withdraw(seller: User, id: string): Promise<SupplyRequestDto> {
    return this.decide({ id, sellerId: seller.id }, { status: "WITHDRAWN" });
  }

  // ---- Recipient (buyer, or seller for their orders) ----

  /** Requests on the user's demands or orders, newest first, flagged when accepting would over-commit. */
  async listForBuyer(buyer: User, status?: "PENDING"): Promise<SupplyRequestDto[]> {
    const rows = await this.prisma.supplyRequest.findMany({
      where: { buyerId: buyer.id, status },
      orderBy: { createdAt: "desc" },
      include: REQUEST_INCLUDE,
    });
    const demandIds = [...new Set(rows.filter((r) => r.status === "PENDING" && r.demandId).map((r) => r.demandId!))];
    const demands = new Map(
      (await this.prisma.demand.findMany({ where: { id: { in: demandIds } }, include: DEMAND_INCLUDE })).map((d) => [
        d.id,
        toDemandDto(d),
      ]),
    );
    const orderIds = [...new Set(rows.filter((r) => r.status === "PENDING" && r.targetOrderId).map((r) => r.targetOrderId!))];
    const orders = new Map(
      (await this.prisma.sellerOrder.findMany({ where: { id: { in: orderIds } }, include: TARGET_ORDER_INCLUDE })).map((o) => [
        o.id,
        unassignedOf(o),
      ]),
    );
    return rows.map((r) => {
      if (r.status !== "PENDING") return toDto(r);
      if (r.targetOrderId) {
        const open = orders.get(r.targetOrderId);
        return toDto(r, open !== undefined && milli(r.quantity.toNumber()) > milli(open));
      }
      const d = r.demandId ? demands.get(r.demandId) : undefined;
      return toDto(r, d ? milli(r.quantity.toNumber()) > milli(notArrangedOf(d, r.portionId)) : false);
    });
  }

  /**
   * Adds the request to the buyer's supplies as a PENDING supply from the seller, and marks it accepted.
   * Refuses (409) when it would go over what's still not arranged, unless `force`.
   */
  async accept(buyer: User, id: string, force = false): Promise<SupplyRequestDto> {
    return this.prisma.$transaction(async (tx) => {
      // Locked, then read: a racing withdraw, reject or second accept is seen and refused (see lockRow).
      await lockRow(tx, "supply_requests", id);
      const req = await tx.supplyRequest.findFirst({ where: { id, buyerId: buyer.id }, include: REQUEST_INCLUDE });
      if (!req) throw new NotFoundException("Supply request not found.");
      if (req.status !== "PENDING") throw new BadRequestException(`This request is already ${req.status.toLowerCase()}.`);
      const accepted = await this.acceptLoaded(tx, req, force);
      const answer = { type: "REQUEST_ACCEPTED", target: "MY_REQUEST" } as const;
      await notify(tx, { ...answer, userId: req.sellerId, targetId: id, actor: buyer, ...factsOf(req) });
      return accepted;
    });
  }

  /**
   * Accepts a PENDING request already loaded (with REQUEST_INCLUDE) inside a transaction: on a demand it adds a
   * PENDING supply and an order for the requester; on an order it adds a confirmed piece. Also used for deals made
   * from produce offers (OffersService), which pass force because the buyer chose the quantity themselves.
   */
  async acceptLoaded(tx: Prisma.TransactionClient, req: RequestRow, force = false): Promise<SupplyRequestDto> {
    const id = req.id;
    if (req.targetOrderId) return this.acceptForOrder(tx, req);
    if (!req.demandId) throw new BadRequestException("The demand for this request was deleted. Reject it instead.");

    // The demand is locked so two accepts at once can't both fit in what it still needs.
    await lockRow(tx, "demands", req.demandId);
    const row = await tx.demand.findUnique({ where: { id: req.demandId }, include: DEMAND_INCLUDE });
    if (!row) throw new BadRequestException("The demand for this request was deleted. Reject it instead.");
    if (row.unit !== req.unit) {
      throw new BadRequestException(`The demand is now in ${row.unit} but this request is in ${req.unit}. Reject it and ask for a new one.`);
    }
    const demand = toDemandDto(row);

    // The portion may have been edited since: match by id, then by day.
    let portionId: string | null = null;
    if (demand.fulfillment === "PORTIONS") {
      const due = req.portionDueDate ? toIso(req.portionDueDate) : null;
      const portion = demand.portions.find((p) => p.id === req.portionId) ?? demand.portions.find((p) => p.dueDate === due);
      if (!portion) throw new BadRequestException("That portion no longer exists. Reject this request instead.");
      portionId = portion.id;
    }

    const quantity = req.quantity.toNumber();
    const open = notArrangedOf(demand, portionId);
    if (!force && milli(quantity) > milli(open)) {
      throw new ConflictException(
        `Accepting ${quantity} ${req.unit} would go over what's still not arranged with suppliers (${open} ${req.unit}). ` +
          "Accept anyway, or reject it.",
      );
    }

    // The seller as one of the buyer's traders, so the supply counts in their deals.
    const trader =
      (await tx.trader.findFirst({ where: { ownerId: req.buyerId, userId: req.sellerId }, select: { id: true } })) ??
      (await tx.trader.create({
        data: {
          ownerId: req.buyerId,
          userId: req.sellerId,
          name: fullName(req.seller),
          email: (await tx.user.findUniqueOrThrow({ where: { id: req.sellerId }, select: { email: true } })).email,
        },
        select: { id: true },
      }));
    const supply = await tx.supply.create({
      data: {
        userId: req.buyerId,
        traderId: trader.id,
        demandId: demand.id,
        portionId,
        supplierName: fullName(req.seller),
        date: req.date,
        quantity: req.quantity,
        unitPrice: req.unitPrice,
        notes: req.notes,
        status: "PENDING",
      },
    });
    await tx.supplyRequest.update({
      where: { id },
      data: { status: "ACCEPTED", supplyId: supply.id, portionId, decidedAt: new Date() },
    });
    // The seller now fills it from their Orders tab.
    await tx.sellerOrder.create({ data: { sellerId: req.sellerId, requestId: id } });
    const updated = await tx.supplyRequest.findUniqueOrThrow({ where: { id }, include: REQUEST_INCLUDE });
    await this.feed.syncDemand(tx, demand.id);
    return toDto(updated);
  }

  /**
   * The seller takes a supplier on for their order: a CONFIRMED piece from that supplier, at their price and day.
   * Pieces can never add up to more than the order, so there is no "accept anyway".
   */
  private async acceptForOrder(tx: Prisma.TransactionClient, req: RequestRow): Promise<SupplyRequestDto> {
    await lockRow(tx, "seller_orders", req.targetOrderId!);
    const order = await tx.sellerOrder.findFirst({
      where: { id: req.targetOrderId!, sellerId: req.buyerId },
      include: TARGET_ORDER_INCLUDE,
    });
    if (!order) throw new BadRequestException("That order no longer exists. Reject this request instead.");
    if (order.status === "DELIVERED" || order.status === "CANCELLED") {
      throw new BadRequestException(`This order is ${order.status.toLowerCase()}; it can't take suppliers.`);
    }
    if (buyerProblemOf(orderTerms(order))) {
      throw new BadRequestException("The buyer cancelled or removed this supply. Contact the buyer before sourcing more.");
    }
    const open = unassignedOf(order);
    if (milli(req.quantity.toNumber()) > milli(open)) {
      throw new BadRequestException(
        `Only ${open} ${orderTerms(order).unit} of this order is left to assign. Reject this request, or free up quantity first.`,
      );
    }
    const piece = await tx.orderPiece.create({
      data: {
        orderId: order.id,
        supplierName: fullName(req.seller),
        supplierUserId: req.sellerId,
        quantity: req.quantity,
        unitPrice: req.unitPrice,
        date: req.date,
        notes: req.notes,
        status: "CONFIRMED",
      },
    });
    await tx.supplyRequest.update({ where: { id: req.id }, data: { status: "ACCEPTED", pieceId: piece.id, decidedAt: new Date() } });
    // The supplier fills its piece from its own stock: it gets an order of its own for it (see OrderTerms.piece).
    await tx.sellerOrder.create({ data: { sellerId: req.sellerId, requestId: req.id } });
    const updated = await tx.supplyRequest.findUniqueOrThrow({ where: { id: req.id }, include: REQUEST_INCLUDE });
    await this.feed.syncOrder(tx, order.id);
    return toDto(updated);
  }

  async reject(buyer: User, id: string, reason?: string): Promise<SupplyRequestDto> {
    return this.decide({ id, buyerId: buyer.id }, { status: "REJECTED", rejectReason: reason || null }, buyer);
  }

  /** Moves one of the caller's PENDING requests to a final status. */
  private async decide(
    where: { id: string; sellerId?: string; buyerId?: string },
    data: { status: "WITHDRAWN" | "REJECTED"; rejectReason?: string | null },
    rejecter?: User,
  ): Promise<SupplyRequestDto> {
    const existing = await this.prisma.supplyRequest.findFirst({ where, select: { status: true } });
    if (!existing) throw new NotFoundException("Supply request not found.");
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.supplyRequest.updateMany({
        where: { ...where, status: "PENDING" },
        data: { ...data, decidedAt: new Date() },
      });
      if (!count) throw new BadRequestException(`This request is already ${existing.status.toLowerCase()}.`);
      const row = await tx.supplyRequest.findUniqueOrThrow({ where: { id: where.id }, include: REQUEST_INCLUDE });
      if (rejecter) {
        const answer = { type: "REQUEST_REJECTED", target: "MY_REQUEST", note: row.rejectReason } as const;
        await notify(tx, { ...answer, userId: row.sellerId, targetId: row.id, actor: rejecter, ...factsOf(row) });
      }
      return toDto(row);
    });
  }
}
