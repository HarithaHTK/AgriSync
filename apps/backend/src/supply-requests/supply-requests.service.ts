import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma, User } from "../generated/prisma/client.js";
import { periodEnd, toDate, toIso } from "../consumption/consumption.rollup.js";
import { FeedService } from "../feed/feed.service.js";
import type { FeedPostPortionDto } from "../feed/dto/feed.dto.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { DEMAND_INCLUDE, fromMilli, milli, toDemandDto } from "../supply-demand/demand.mapper.js";
import type { DemandDto } from "../supply-demand/dto/demand.dto.js";
import type { SendSupplyRequestDto, SupplyRequestDto } from "./dto/supply-request.dto.js";

const REQUEST_INCLUDE = {
  seller: { select: { firstName: true, lastName: true } },
  buyer: { select: { firstName: true, lastName: true } },
  post: { select: { status: true } },
  order: { select: { id: true } },
} as const satisfies Prisma.SupplyRequestInclude;
type RequestRow = Prisma.SupplyRequestGetPayload<{ include: typeof REQUEST_INCLUDE }>;

const isRealDate = (iso: string) => !Number.isNaN(toDate(iso).getTime()) && toIso(toDate(iso)) === iso;
const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`;

/** What the demand (or one portion) still has no supplier for, counting PENDING supplies: quantity − committed. */
function notArrangedOf(d: DemandDto, portionId: string | null): number {
  const target = portionId ? d.portions.find((p) => p.id === portionId) : d;
  if (!target) return 0;
  return fromMilli(Math.max(0, milli(target.quantity) - milli(target.committed)));
}

function toDto(r: RequestRow, overCommits = false): SupplyRequestDto {
  const start = toIso(r.periodStart);
  return {
    id: r.id,
    status: r.status,
    sellerId: r.sellerId,
    seller: { firstName: r.seller.firstName, lastName: r.seller.lastName },
    buyer: { firstName: r.buyer.firstName, lastName: r.buyer.lastName },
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
    overCommits,
    decidedAt: r.decidedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  };
}

/**
 * Sellers request to supply part of a buyer's published demand. Requests stay apart from the buyer's supplies
 * until the buyer accepts one, which adds it as a PENDING supply.
 */
@Injectable()
export class SupplyRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly feed: FeedService,
  ) {}

  // ---- Seller ----

  async send(seller: User, dto: SendSupplyRequestDto): Promise<SupplyRequestDto> {
    const post = await this.prisma.feedPost.findUnique({
      where: { id: dto.postId },
      include: { demand: { select: { id: true, fulfillment: true } } },
    });
    if (!post || !post.demand) throw new BadRequestException("This post is no longer on the feed.");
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

    const created = await this.prisma.supplyRequest.create({
      data: {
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
      },
      include: REQUEST_INCLUDE,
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

  async withdraw(seller: User, id: string): Promise<SupplyRequestDto> {
    return this.decide({ id, sellerId: seller.id }, { status: "WITHDRAWN" });
  }

  // ---- Buyer ----

  /** Requests on the buyer's demands, newest first, flagged when accepting would over-commit the demand. */
  async listForBuyer(buyer: User): Promise<SupplyRequestDto[]> {
    const rows = await this.prisma.supplyRequest.findMany({
      where: { buyerId: buyer.id },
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
    return rows.map((r) => {
      const d = r.status === "PENDING" && r.demandId ? demands.get(r.demandId) : undefined;
      return toDto(r, d ? milli(r.quantity.toNumber()) > milli(notArrangedOf(d, r.portionId)) : false);
    });
  }

  /**
   * Adds the request to the buyer's supplies as a PENDING supply from the seller, and marks it accepted.
   * Refuses (409) when it would go over what's still not arranged, unless `force`.
   */
  async accept(buyer: User, id: string, force = false): Promise<SupplyRequestDto> {
    return this.prisma.$transaction(async (tx) => {
      const req = await tx.supplyRequest.findFirst({ where: { id, buyerId: buyer.id }, include: REQUEST_INCLUDE });
      if (!req) throw new NotFoundException("Supply request not found.");
      if (req.status !== "PENDING") throw new BadRequestException(`This request is already ${req.status.toLowerCase()}.`);
      if (!req.demandId) throw new BadRequestException("The demand for this request was deleted. Reject it instead.");

      const row = await tx.demand.findUnique({ where: { id: req.demandId }, include: DEMAND_INCLUDE });
      if (!row) throw new BadRequestException("The demand for this request was deleted. Reject it instead.");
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

      // Link it to the buyer's supplier entry for this seller, if they have one.
      const supplier = await tx.supplier.findFirst({ where: { buyerId: buyer.id, sellerId: req.sellerId }, select: { id: true } });
      const supply = await tx.supply.create({
        data: {
          userId: buyer.id,
          supplierId: supplier?.id ?? null,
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
    });
  }

  async reject(buyer: User, id: string, reason?: string): Promise<SupplyRequestDto> {
    return this.decide({ id, buyerId: buyer.id }, { status: "REJECTED", rejectReason: reason || null });
  }

  /** Moves one of the caller's PENDING requests to a final status. */
  private async decide(
    where: { id: string; sellerId?: string; buyerId?: string },
    data: { status: "WITHDRAWN" | "REJECTED"; rejectReason?: string | null },
  ): Promise<SupplyRequestDto> {
    const existing = await this.prisma.supplyRequest.findFirst({ where, select: { status: true } });
    if (!existing) throw new NotFoundException("Supply request not found.");
    const { count } = await this.prisma.supplyRequest.updateMany({
      where: { ...where, status: "PENDING" },
      data: { ...data, decidedAt: new Date() },
    });
    if (!count) throw new BadRequestException(`This request is already ${existing.status.toLowerCase()}.`);
    return toDto(await this.prisma.supplyRequest.findUniqueOrThrow({ where: { id: where.id }, include: REQUEST_INCLUDE }));
  }
}
