import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, type User } from "../generated/prisma/client.js";
import { periodEnd, toDate, toIso } from "../consumption/consumption.rollup.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { DEMAND_INCLUDE, type DemandRow, fromMilli, milli, toDemandDto } from "../supply-demand/demand.mapper.js";
import type { FeedPostDto, FeedPostEventTypeName, FeedPostPortionDto, FeedPostStatusName, ListFeedQueryDto } from "./dto/feed.dto.js";

type Db = Prisma.TransactionClient | PrismaService;

const POST_INCLUDE = {
  user: { select: { firstName: true, lastName: true } },
  events: { orderBy: [{ createdAt: "desc" }, { id: "desc" }] },
} as const satisfies Prisma.FeedPostInclude;
type PostRow = Prisma.FeedPostGetPayload<{ include: typeof POST_INCLUDE }>;

/** Still needed: quantity − arranged, never below 0. */
const remainingOf = (quantity: number, arranged: number) => fromMilli(Math.max(0, milli(quantity) - milli(arranged)));

/**
 * What counts as taken on the feed: AGREED and SUPPLIED supplies. PENDING ones are still only being discussed,
 * so sellers can still offer that quantity. Returns the total and per-portion amounts (in the demand's unit).
 */
function arrangedOf(row: DemandRow): { total: number; byPortion: Map<string, number> } {
  let total = 0;
  const byPortion = new Map<string, number>();
  for (const s of row.supplies) {
    if (s.status !== "AGREED" && s.status !== "SUPPLIED") continue;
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
    demandId: p.demandId,
    buyer: { firstName: p.user.firstName, lastName: p.user.lastName },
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
 * Buyers publish unfulfilled demands to a public feed that every seller can read. A post mirrors its demand
 * (kept in sync by SupplyDemandService) and is never deleted: it closes instead, keeping its change history.
 */
@Injectable()
export class FeedService {
  constructor(private readonly prisma: PrismaService) {}

  async listFeed(query: ListFeedQueryDto): Promise<FeedPostDto[]> {
    const rows = await this.prisma.feedPost.findMany({
      where: query.status ? { status: query.status } : {},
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

  async publish(user: User, demandId: string): Promise<FeedPostDto> {
    const row = await this.prisma.demand.findFirst({
      where: { id: demandId, userId: user.id },
      include: { ...DEMAND_INCLUDE, feedPost: { select: { id: true } } },
    });
    if (!row) throw new BadRequestException("Choose one of your demands.");
    if (row.feedPost) throw new ConflictException("This demand is already published to the feed.");
    const { status, data: snapshot } = snapshotOf(row);
    if (status === "CLOSED") {
      throw new BadRequestException("Suppliers have already agreed to the whole quantity, so there's nothing to publish.");
    }

    const created = await this.prisma.feedPost.create({
      data: {
        ...snapshot,
        userId: user.id,
        demandId,
        events: { create: { type: "PUBLISHED", quantity: snapshot.quantity, remaining: snapshot.remaining } },
      },
      include: POST_INCLUDE,
    });
    return toPostDto(created);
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

    const { status, data: next } = snapshotOf(row);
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
      events.push({ type: status === "CLOSED" ? "CLOSED" : "REOPENED", previousQuantity: null, previousRemaining: null });
    }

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
      toIso(next.periodStart) === toIso(post.periodStart);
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

  /** The buyer takes their post off the feed. The demand stays; it can be published again later. */
  async remove(user: User, id: string): Promise<void> {
    const post = await this.prisma.feedPost.findFirst({ where: { id, userId: user.id }, select: { id: true } });
    if (!post) throw new NotFoundException("Feed post not found.");
    await this.prisma.$transaction(async (tx) => {
      await this.cancelPendingRequests(tx, id);
      await tx.feedPost.delete({ where: { id } });
    });
  }

  /** Sellers' requests still waiting on a post that is going away are cancelled (the rows stay for the seller). */
  private async cancelPendingRequests(db: Db, postId: string): Promise<void> {
    await db.supplyRequest.updateMany({
      where: { postId, status: "PENDING" },
      data: { status: "CANCELLED", decidedAt: new Date() },
    });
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
