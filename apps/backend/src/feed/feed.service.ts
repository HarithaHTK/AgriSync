import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { buyerProblemOf, ORDER_TERMS_INCLUDE, orderTerms } from "../common/order-terms.js";
import { assignedMilli, countsTowardOrder, fromStockMilli, ORDER_STOCK_INCLUDE, PIECE_FILL_SELECT } from "../common/order-fill.js";
import { Prisma, type User } from "../generated/prisma/client.js";
import { periodEnd, toDate, toIso } from "../consumption/consumption.rollup.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { DEMAND_INCLUDE, type DemandRow, fromMilli, milli, toDemandDto } from "../supply-demand/demand.mapper.js";
import { normalizeVisibleTo } from "../common/visible-to.js";
import {
  DEFAULT_VISIBLE_TO,
  type MarketRoleName,
  type FeedPostDto,
  type FeedPostEventTypeName,
  type FeedPostPortionDto,
  type FeedPostStatusName,
  type ListFeedQueryDto,
} from "./dto/feed.dto.js";
import { factsOf, notify } from "../notifications/notify.js";

type Db = Prisma.TransactionClient | PrismaService;

const POST_INCLUDE = {
  user: { select: { firstName: true, lastName: true, role: true } },
  events: { orderBy: [{ createdAt: "desc" }, { id: "desc" }] },
} as const satisfies Prisma.FeedPostInclude;
type PostRow = Prisma.FeedPostGetPayload<{ include: typeof POST_INCLUDE }>;

/** What an order post mirrors: the order, its terms (product, period, quantity; market or off-market) and its pieces. */
const ORDER_INCLUDE = {
  ...ORDER_TERMS_INCLUDE,
  pieces: { select: PIECE_FILL_SELECT },
  ...ORDER_STOCK_INCLUDE,
} as const satisfies Prisma.SellerOrderInclude;
type OrderRow = Prisma.SellerOrderGetPayload<{ include: typeof ORDER_INCLUDE }>;

/**
 * Whether a user of this role can request to supply a post shown to these roles. Buyers only *view* other buyers'
 * demands (market intelligence); supplying a demand is for sellers and suppliers. On a seller's order post, whoever the
 * seller shows it to can offer.
 */
export const canRequestOn = (role: User["role"], visibleTo: readonly User["role"][], source: "DEMAND" | "ORDER" = "DEMAND") =>
  role !== "ADMIN" && visibleTo.includes(role) && !(source === "DEMAND" && role === "BUYER");


type Snapshot = { status: FeedPostStatusName; data: ReturnType<typeof snapshotOf>["data"] };

/** Still needed: quantity − arranged, never below 0. */
const remainingOf = (quantity: number, arranged: number) => fromMilli(Math.max(0, milli(quantity) - milli(arranged)));

/**
 * What counts as taken on the feed: AGREED and SUPPLIED supplies, and PENDING ones the buyer committed to by accepting
 * a seller's request (or an off-market deal). A PENDING supply the buyer only noted down themselves is still being
 * discussed, so sellers can still offer that quantity. Returns the total and per-portion amounts (in the demand's unit).
 */
const isCommitted = (s: DemandRow["supplies"][number]) =>
  s.status === "AGREED" || s.status === "SUPPLIED" || (s.status === "PENDING" && (!!s.request || !!s.fromTrade));

function arrangedOf(row: DemandRow): { total: number; byPortion: Map<string, number> } {
  let total = 0;
  const byPortion = new Map<string, number>();
  for (const s of row.supplies) {
    if (!isCommitted(s)) continue;
    const q = milli(s.quantity.toNumber());
    total += q;
    if (s.portionId) byPortion.set(s.portionId, (byPortion.get(s.portionId) ?? 0) + q);
  }
  return { total: fromMilli(total), byPortion: new Map([...byPortion].map(([k, v]) => [k, fromMilli(v)])) };
}

/** The demand fields a post mirrors, and whether it is still open (agreed + supplied below the quantity). */
function snapshotOf(row: DemandRow) {
  const d = toDemandDto(row);
  const arranged = arrangedOf(row);
  const portions: FeedPostPortionDto[] = d.portions.map((p) => ({
    id: p.id,
    dueDate: p.dueDate,
    quantity: p.quantity,
    remaining: remainingOf(p.quantity, arranged.byPortion.get(p.id) ?? 0),
  }));
  const remaining = remainingOf(d.quantity, arranged.total);
  const status: FeedPostStatusName = milli(remaining) === 0 ? "CLOSED" : "OPEN";
  return {
    status,
    data: {
      productName: d.product,
      category: d.category,
      period: d.period,
      periodStart: toDate(d.periodStart),
      unit: d.unit,
      fulfillment: d.fulfillment,
      notes: d.notes,
      quantity: d.quantity,
      supplied: d.supplied,
      arranged: arranged.total,
      remaining,
      portions: portions as unknown as Prisma.InputJsonValue,
      dueDate: null as Date | null,
    },
  };
}

/** True while the seller can still take suppliers on for the order (same rule as editing its pieces). */
const orderTakesSuppliers = (o: Pick<OrderRow, "status">) => o.status === "IN_PROGRESS" || o.status === "READY";

/**
 * An order post mirrors the order: still needed is what no piece or stock from the seller's lots covers yet (pieces
 * that aren't cancelled count, the same rule that caps them at the order quantity). It closes when that reaches 0 or the order is delivered or cancelled.
 */
function orderSnapshotOf(o: OrderRow) {
  const r = orderTerms(o);
  const active = o.pieces.filter(countsTowardOrder);
  const sum = (ps: typeof active) => fromMilli(ps.reduce((n, p) => n + milli(p.quantity.toNumber()), 0));
  const quantity = r.quantity.toNumber();
  // Stock from the seller's own lots is in hand, so it counts as arranged and supplied.
  const fromStock = fromMilli(fromStockMilli(o));
  const arranged = fromMilli(assignedMilli(o));
  const remaining = remainingOf(quantity, arranged);
  const status: FeedPostStatusName = milli(remaining) > 0 && orderTakesSuppliers(o) ? "OPEN" : "CLOSED";
  return {
    status,
    data: {
      productName: r.productName,
      category: r.category,
      period: r.period,
      periodStart: r.periodStart,
      unit: r.unit,
      fulfillment: "AT_ONCE" as const,
      notes: o.notes,
      quantity,
      supplied: fromMilli(milli(sum(active.filter((p) => p.status === "RECEIVED"))) + milli(fromStock)),
      arranged,
      remaining,
      portions: [] as unknown as Prisma.InputJsonValue,
      dueDate: r.date as Date | null,
    },
  };
}

/** Compares stored portion lists field by field (jsonb doesn't keep key order). */
const portionKey = (v: unknown) =>
  ((v as FeedPostPortionDto[] | null) ?? []).map((p) => `${p.id}:${p.dueDate}:${milli(p.quantity)}:${milli(p.remaining)}`).join("|");
const samePortions = (a: unknown, b: unknown) => portionKey(a) === portionKey(b);

const num = (d: Prisma.Decimal) => d.toNumber();
const numOrNull = (d: Prisma.Decimal | null) => d?.toNumber() ?? null;

function toPostDto(p: PostRow): FeedPostDto {
  const start = toIso(p.periodStart);
  return {
    id: p.id,
    source: p.user.role === "SUPPLIER" ? "SUPPLIER" : p.user.role === "SELLER" ? "SELLER" : "BUYER",
    visibleTo: normalizeVisibleTo(p.visibleTo),
    demandId: p.demandId,
    orderId: p.orderId,
    postedBy: { firstName: p.user.firstName, lastName: p.user.lastName },
    dueDate: p.dueDate ? toIso(p.dueDate) : null,
    product: p.productName,
    category: p.category,
    period: p.period,
    periodStart: start,
    periodEnd: periodEnd(p.period, start),
    unit: p.unit,
    fulfillment: p.fulfillment,
    notes: p.notes,
    quantity: num(p.quantity),
    supplied: num(p.supplied),
    arranged: num(p.arranged),
    remaining: num(p.remaining),
    portions: (p.portions as unknown as FeedPostPortionDto[]) ?? [],
    status: p.status,
    closedAt: p.closedAt?.toISOString() ?? null,
    publishedAt: p.publishedAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    events: p.events.map((e) => ({
      id: e.id,
      type: e.type,
      quantity: num(e.quantity),
      remaining: num(e.remaining),
      previousQuantity: numOrNull(e.previousQuantity),
      previousRemaining: numOrNull(e.previousRemaining),
      createdAt: e.createdAt.toISOString(),
    })),
  };
}

/**
 * The AgriSync feed. Buyers publish unfulfilled demands, to sellers or to sellers and suppliers; sellers publish the
 * part of an order still without a supplier, to suppliers. A post mirrors its source (kept in sync by
 * SupplyDemandService and OrdersService) and is never deleted by changes: it closes instead, keeping its history.
 */
@Injectable()
export class FeedService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Posts for the viewer's role (sellers: buyers' posts for sellers; suppliers: posts for suppliers; buyers: other
   * buyers' demands, view only), never their own.
   */
  async listFeed(user: User, query: ListFeedQueryDto): Promise<FeedPostDto[]> {
    const rows = await this.prisma.feedPost.findMany({
      where: {
        visibleTo: { has: user.role },
        userId: { not: user.id },
        ...(query.status ? { status: query.status } : {}),
      },
      // OPEN sorts before CLOSED (enum order), then most recently changed first.
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
      include: POST_INCLUDE,
    });
    return rows.map(toPostDto);
  }

  async listMine(user: User): Promise<FeedPostDto[]> {
    const rows = await this.prisma.feedPost.findMany({
      where: { userId: user.id },
      orderBy: { publishedAt: "desc" },
      include: POST_INCLUDE,
    });
    return rows.map(toPostDto);
  }

  async publish(user: User, demandId: string, visibleTo: MarketRoleName[] = DEFAULT_VISIBLE_TO): Promise<FeedPostDto> {
    const row = await this.prisma.demand.findFirst({
      where: { id: demandId, userId: user.id },
      include: { ...DEMAND_INCLUDE, feedPost: { select: { id: true } } },
    });
    if (!row) throw new BadRequestException("Choose one of your demands.");
    if (row.feedPost) throw new ConflictException("This demand is already on the market.");
    const { status, data: snapshot } = snapshotOf(row);
    if (status === "CLOSED") {
      throw new BadRequestException("Suppliers have already agreed to the whole quantity, so there's nothing to add to the market.");
    }

    const created = await this.prisma.feedPost.create({
      data: {
        ...snapshot,
        userId: user.id,
        demandId,
        visibleTo: normalizeVisibleTo(visibleTo),
        events: { create: { type: "PUBLISHED", quantity: snapshot.quantity, remaining: snapshot.remaining } },
      },
      include: POST_INCLUDE,
    });
    return toPostDto(created);
  }

  /** A seller (or supplier) publishes the part of an order no supplier covers yet, for suppliers to offer on. */
  async publishOrder(seller: User, orderId: string, visibleTo: MarketRoleName[] = ["SUPPLIER"]): Promise<FeedPostDto> {
    const order = await this.prisma.sellerOrder.findFirst({
      where: { id: orderId, sellerId: seller.id },
      include: { ...ORDER_INCLUDE, feedPost: { select: { id: true } } },
    });
    if (!order) throw new BadRequestException("Choose one of your orders.");
    if (order.feedPost) throw new ConflictException("This order is already on the market.");
    if (!orderTakesSuppliers(order)) throw new BadRequestException(`This order is ${order.status.toLowerCase().replace("_", " ")}; it can't take suppliers.`);
    if (buyerProblemOf(orderTerms(order))) {
      throw new BadRequestException("The buyer cancelled or removed this supply. Contact the buyer before sourcing more.");
    }
    const { status, data: snapshot } = orderSnapshotOf(order);
    if (status === "CLOSED") throw new BadRequestException("Suppliers already cover the whole order, so there's nothing to add to the market.");

    const created = await this.prisma.feedPost.create({
      data: {
        ...snapshot,
        userId: seller.id,
        orderId,
        visibleTo: normalizeVisibleTo(visibleTo),
        events: { create: { type: "PUBLISHED", quantity: snapshot.quantity, remaining: snapshot.remaining } },
      },
      include: POST_INCLUDE,
    });
    return toPostDto(created);
  }

  /**
   * The buyer changes who sees their post. Unticking sellers or suppliers cancels that role's pending requests on
   * it (they can no longer see the post to follow them up).
   */
  async setAudience(user: User, id: string, visibleTo: MarketRoleName[]): Promise<FeedPostDto> {
    const post = await this.prisma.feedPost.findFirst({ where: { id, userId: user.id } });
    if (!post) throw new NotFoundException("Market post not found.");
    const next = normalizeVisibleTo(visibleTo);
    const dropped = (["BUYER", "SELLER", "SUPPLIER"] as const).filter((r) => post.visibleTo.includes(r) && !next.includes(r));
    const updated = await this.prisma.$transaction(async (tx) => {
      if (dropped.length) {
        await tx.supplyRequest.updateMany({
          where: { postId: id, status: "PENDING", seller: { role: { in: dropped } } },
          data: { status: "CANCELLED", decidedAt: new Date() },
        });
      }
      return tx.feedPost.update({ where: { id }, data: { visibleTo: next }, include: POST_INCLUDE });
    });
    return toPostDto(updated);
  }

  /**
   * Brings a demand's post (if it has one) in line with the demand, and records what changed:
   * quantity up/down, a new still-needed amount, or the post closing/reopening as agreed + supplied crosses the quantity.
   */
  async syncDemand(db: Db, demandId: string): Promise<void> {
    const post = await db.feedPost.findUnique({ where: { demandId } });
    if (!post) return;
    const row = await db.demand.findUnique({ where: { id: demandId }, include: DEMAND_INCLUDE });
    if (!row) return;
    await this.applySnapshot(db, post, snapshotOf(row));
  }

  /**
   * Same for an order's post, after its pieces or status change. A cancelled order's post closes as withdrawn,
   * and suppliers' pending requests on a delivered or cancelled order are cancelled.
   */
  async syncOrder(db: Db, orderId: string): Promise<void> {
    const order = await db.sellerOrder.findUnique({ where: { id: orderId }, include: ORDER_INCLUDE });
    if (!order) return;
    if (!orderTakesSuppliers(order)) {
      await db.supplyRequest.updateMany({
        where: { targetOrderId: orderId, status: "PENDING" },
        data: { status: "CANCELLED", decidedAt: new Date() },
      });
    }
    const post = await db.feedPost.findUnique({ where: { orderId } });
    if (!post) return;
    await this.applySnapshot(db, post, orderSnapshotOf(order), order.status === "CANCELLED" ? "WITHDRAWN" : "CLOSED");
  }

  /** Writes a new snapshot to a post with the events describing the change; does nothing when nothing changed. */
  private async applySnapshot(
    db: Db,
    post: Prisma.FeedPostGetPayload<object>,
    { status, data: next }: Snapshot,
    closeEvent: "CLOSED" | "WITHDRAWN" = "CLOSED",
  ): Promise<void> {
    const before = { quantity: num(post.quantity), remaining: num(post.remaining) };

    const events: { type: FeedPostEventTypeName; previousQuantity: number | null; previousRemaining: number | null }[] = [];
    const quantityChanged = milli(next.quantity) !== milli(before.quantity);
    const remainingChanged = milli(next.remaining) !== milli(before.remaining);
    const prev = {
      previousQuantity: quantityChanged ? before.quantity : null,
      previousRemaining: remainingChanged ? before.remaining : null,
    };
    if (quantityChanged) events.push({ type: next.quantity > before.quantity ? "INCREASED" : "REDUCED", ...prev });
    else if (remainingChanged) events.push({ type: "ARRANGED", ...prev });
    if (status !== post.status) {
      events.push({ type: status === "CLOSED" ? closeEvent : "REOPENED", previousQuantity: null, previousRemaining: null });
    }

    const sameDay = (a: Date | null, b: Date | null) => (a ? toIso(a) : null) === (b ? toIso(b) : null);
    const unchanged =
      !events.length &&
      milli(next.supplied) === milli(num(post.supplied)) &&
      milli(next.arranged) === milli(num(post.arranged)) &&
      samePortions(next.portions, post.portions) &&
      next.productName === post.productName &&
      next.category === post.category &&
      next.notes === post.notes &&
      next.unit === post.unit &&
      next.period === post.period &&
      next.fulfillment === post.fulfillment &&
      toIso(next.periodStart) === toIso(post.periodStart) &&
      sameDay(next.dueDate, post.dueDate);
    if (unchanged) return;

    await db.feedPost.update({
      where: { id: post.id },
      data: {
        ...next,
        status,
        ...(status !== post.status ? { closedAt: status === "CLOSED" ? new Date() : null } : {}),
        events: { create: events.map((e) => ({ ...e, quantity: next.quantity, remaining: next.remaining })) },
      },
    });
  }

  /** The publisher takes their post off the feed. The demand or order stays; it can be published again later. */
  async remove(user: User, id: string): Promise<void> {
    const post = await this.prisma.feedPost.findFirst({ where: { id, userId: user.id }, select: { id: true } });
    if (!post) throw new NotFoundException("Market post not found.");
    await this.prisma.$transaction(async (tx) => {
      await this.cancelPendingRequests(tx, id);
      await tx.feedPost.delete({ where: { id } });
    });
  }

  /** Requests still waiting on a post that is going away are cancelled (the rows stay for the requester). */
  private async cancelPendingRequests(db: Db, postId: string): Promise<void> {
    const waiting = await db.supplyRequest.findMany({
      where: { postId, status: "PENDING" },
      include: { buyer: { select: { id: true, firstName: true, lastName: true } } },
    });
    await db.supplyRequest.updateMany({
      where: { postId, status: "PENDING" },
      data: { status: "CANCELLED", decidedAt: new Date() },
    });
    await notify(
      db,
      ...waiting.map((r) => ({
        userId: r.sellerId,
        type: "REQUEST_CLOSED" as const,
        target: "MY_REQUEST" as const,
        targetId: r.id,
        actor: r.buyer,
        ...factsOf(r),
      })),
    );
  }

  /** Called before a demand is deleted: its post closes as withdrawn and stays in the feed. */
  async withdrawForDemand(db: Db, demandId: string): Promise<void> {
    const post = await db.feedPost.findUnique({ where: { demandId } });
    if (!post) return;
    await this.cancelPendingRequests(db, post.id);
    await db.feedPost.update({
      where: { id: post.id },
      data: {
        status: "CLOSED",
        closedAt: post.closedAt ?? new Date(),
        events: { create: { type: "WITHDRAWN", quantity: post.quantity, remaining: post.remaining } },
      },
    });
  }
}
