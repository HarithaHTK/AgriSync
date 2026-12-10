import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, type User } from "../generated/prisma/client.js";
import { toDate, toIso } from "../consumption/consumption.rollup.js";
import { OfferSyncService } from "../offers/offer-sync.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { StockLotsService } from "../stock/stock-lots.service.js";
import { milli } from "../supply-demand/demand.mapper.js";
import { lockRow } from "../common/lock.js";
import { planPromisedMilli, planRiskOf, planTakenMilli } from "./plan-capacity.js";
import { produceInsights } from "./produce-insights.js";
import type {
  ProduceInsightsDto,
  CreateProducePlanDto,
  ProducePlanDto,
  ProducePlanStatusName,
  UpdateProducePlanDto,
  UpdateProducePlanStatusDto,
} from "./dto/produce-plan.dto.js";
import { factsOf, notify } from "../notifications/notify.js";
import { isDealOver, purposeOf } from "../offers/deal-over.js";

const PLAN_INCLUDE = {
  stockLot: { select: { id: true, code: true } },
  offers: {
    orderBy: { createdAt: "desc" },
    include: { requests: { select: { status: true } } },
  },
} as const satisfies Prisma.ProducePlanInclude;
type PlanRow = Prisma.ProducePlanGetPayload<{ include: typeof PLAN_INCLUDE }>;

/** Crops still in the field: they show under My stocks → Incoming until harvested. */
export const GROWING_STATUSES = ["PLANNED", "PLANTED", "GROWING"] as const satisfies readonly ProducePlanStatusName[];

const today = () => toIso(new Date());
const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`.trim();

function toPlanDto(p: PlanRow): ProducePlanDto {
  return {
    id: p.id,
    productId: p.productId,
    product: p.productName,
    category: p.categoryName,
    unit: p.unit,
    expectedQuantity: p.expectedQuantity.toNumber(),
    plantingDate: p.plantingDate ? toIso(p.plantingDate) : null,
    harvestFrom: toIso(p.harvestFrom),
    harvestUntil: p.harvestUntil ? toIso(p.harvestUntil) : null,
    location: p.location,
    farmLandId: p.farmLandId,
    notes: p.notes,
    status: p.status,
    statusNote: p.statusNote,
    statusUpdatedAt: p.statusUpdatedAt?.toISOString() ?? null,
    harvestedQuantity: p.harvestedQuantity?.toNumber() ?? null,
    harvestedAt: p.harvestedAt ? toIso(p.harvestedAt) : null,
    lot: p.stockLot ? { id: p.stockLot.id, code: p.stockLot.code } : null,
    committed: planTakenMilli(p.offers) / 1000,
    risk: planRiskOf(p, p.offers),
    offers: p.offers.map((o) => ({
      id: o.id,
      status: o.status,
      quantity: o.quantity.toNumber(),
      unitPrice: o.unitPrice.toNumber(),
      available: o.available.toNumber(),
      taken: o.taken.toNumber(),
      pendingRequests: o.requests.filter((r) => r.status === "PENDING").length,
    })),
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

function checkHarvestDates(from: string, until: string | null | undefined, planting: string | null | undefined) {
  if (until && until < from) throw new BadRequestException("The harvest can't end before it starts.");
  if (planting && planting > from) throw new BadRequestException("The harvest can't start before it's planted.");
}

/**
 * A supplier's produce plans: what they expect to grow and when. A plan can go on the market before it's planted
 * (POST /offers with producePlanId), shows under My stocks → Incoming as their own produce while it grows, and its
 * harvest becomes a stock lot that flows like any other stock (quality check, orders, market).
 */
@Injectable()
export class ProducePlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stockLots: StockLotsService,
    private readonly offerSync: OfferSyncService,
  ) {}

  async list(user: User): Promise<ProducePlanDto[]> {
    const rows = await this.prisma.producePlan.findMany({
      where: { userId: user.id },
      include: PLAN_INCLUDE,
      orderBy: [{ harvestFrom: "desc" }, { createdAt: "desc" }],
    });
    return rows.map(toPlanDto);
  }

  /** The supplier's produce at a glance (per product, per status, and the 8-week harvest outlook). */
  async insights(user: User): Promise<ProduceInsightsDto> {
    return produceInsights(await this.list(user));
  }

  async create(user: User, dto: CreateProducePlanDto): Promise<ProducePlanDto> {
    return toPlanDto(await this.createIn(this.prisma, user, dto));
  }

  /** create, with the caller's client (a transaction when a request for land is accepted, which sets farmLandId). */
  async createIn(db: Prisma.TransactionClient | PrismaService, user: User, dto: CreateProducePlanDto, farmLandId: string | null = null) {
    checkHarvestDates(dto.harvestFrom, dto.harvestUntil, dto.plantingDate);
    const product = await this.productFor(user, dto.product);
    return db.producePlan.create({
      data: {
        farmLandId,
        userId: user.id,
        productId: product?.id ?? null,
        productName: dto.product,
        categoryName: product?.category?.name ?? null,
        unit: dto.unit,
        expectedQuantity: dto.expectedQuantity,
        plantingDate: dto.plantingDate ? toDate(dto.plantingDate) : null,
        harvestFrom: toDate(dto.harvestFrom),
        harvestUntil: dto.harvestUntil ? toDate(dto.harvestUntil) : null,
        location: dto.location || null,
        notes: dto.notes || null,
      },
      include: PLAN_INCLUDE,
    });
  }

  async update(user: User, id: string, dto: UpdateProducePlanDto): Promise<ProducePlanDto> {
    const plan = await this.mine(user, id);
    if (plan.status === "HARVESTED") throw new BadRequestException("This crop is harvested; its stock is under My stocks.");
    if (dto.unit !== undefined && dto.unit !== plan.unit && plan.offers.length) {
      throw new BadRequestException("This plan is on the market, so its unit can't change.");
    }
    const from = dto.harvestFrom ?? toIso(plan.harvestFrom);
    const until = dto.harvestUntil !== undefined ? dto.harvestUntil : plan.harvestUntil ? toIso(plan.harvestUntil) : null;
    const planting = dto.plantingDate !== undefined ? dto.plantingDate : plan.plantingDate ? toIso(plan.plantingDate) : null;
    checkHarvestDates(from, until, planting);
    const product = dto.product !== undefined && dto.product !== plan.productName ? await this.productFor(user, dto.product) : undefined;

    const row = await this.prisma.$transaction(async (tx) => {
      // Locked, and the offers re-read, so a new offer can't slip in while the expected harvest is lowered.
      await lockRow(tx, "produce_plans", id);
      const offers = await tx.produceOffer.findMany({
        where: { producePlanId: id },
        select: { id: true, status: true, quantity: true, taken: true, availableFrom: true, availableUntil: true },
      });
      // All the plan's offers together may promise at most the expected harvest (see plan-capacity.ts).
      const promised = planPromisedMilli(offers);
      if (dto.expectedQuantity !== undefined && milli(dto.expectedQuantity) < promised) {
        throw new BadRequestException(
          `Your offers of this crop promise ${promised / 1000} ${plan.unit} in total; expect at least that much, or lower or close an offer first.`,
        );
      }
      // A delayed (or earlier) harvest moves the offers still on sale with it, so buyers see the real date.
      const oldFrom = toIso(plan.harvestFrom);
      const oldUntil = plan.harvestUntil ? toIso(plan.harvestUntil) : null;
      for (const o of offers.filter((o) => o.status !== "CLOSED")) {
        const oFrom = toIso(o.availableFrom);
        const oUntil = o.availableUntil ? toIso(o.availableUntil) : null;
        const newFrom = oFrom < from || oFrom === oldFrom ? from : oFrom;
        let newUntil = oUntil === oldUntil ? until : oUntil;
        if (newUntil && newUntil < newFrom) newUntil = until && until >= newFrom ? until : null;
        if (newFrom !== oFrom || newUntil !== oUntil) {
          await tx.produceOffer.update({
            where: { id: o.id },
            data: { availableFrom: toDate(newFrom), availableUntil: newUntil ? toDate(newUntil) : null },
          });
        }
      }
      return tx.producePlan.update({
        where: { id },
        data: {
          ...(dto.product !== undefined ? { productName: dto.product } : {}),
          ...(product !== undefined ? { productId: product?.id ?? null, categoryName: product?.category?.name ?? null } : {}),
          ...(dto.unit !== undefined ? { unit: dto.unit } : {}),
          ...(dto.expectedQuantity !== undefined ? { expectedQuantity: dto.expectedQuantity } : {}),
          ...(dto.location !== undefined ? { location: dto.location || null } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes || null } : {}),
          plantingDate: planting ? toDate(planting) : null,
          harvestFrom: toDate(from),
          harvestUntil: until ? toDate(until) : null,
        },
        include: PLAN_INCLUDE,
      });
    });
    return toPlanDto(row);
  }

  /** Moves the crop on (or back). HARVESTED puts the harvest into stock as a lot; FAILED closes its offers. */
  async setStatus(user: User, id: string, dto: UpdateProducePlanStatusDto): Promise<ProducePlanDto> {
    const plan = await this.mine(user, id);
    if (plan.status === "HARVESTED") throw new BadRequestException("This crop is already harvested.");
    const date = dto.date ?? today();

    await this.prisma.$transaction(async (tx) => {
      if (dto.status === "HARVESTED") {
        await this.harvest(tx, user, id, dto.harvestedQuantity, date, dto.note, dto.confirmShortfall);
        return;
      }
      if (dto.status === "FAILED") {
        // Told it failed, which says more than "your request closed".
        if (plan.status !== "FAILED") await this.tellRequesters(tx, user, id, "CROP_FAILED", ["PENDING", "ACCEPTED"], dto.note);
        // Off the market: pending requests are cancelled; accepted ones stay as orders for the supplier to handle.
        for (const o of plan.offers.filter((o) => o.status === "OPEN")) {
          await this.offerSync.cancelPending(tx, o.id, { tell: false });
          await tx.produceOffer.update({ where: { id: o.id }, data: { status: "CLOSED", autoClosed: false, closedAt: new Date() } });
        }
      }
      await tx.producePlan.update({
        where: { id },
        data: {
          status: dto.status,
          statusNote: dto.note ?? null,
          statusUpdatedAt: new Date(),
          ...(dto.status === "PLANTED" ? { plantingDate: toDate(date) } : {}),
        },
      });
    });
    return toPlanDto(await this.mine(user, id));
  }

  /**
   * Harvests a plan into the supplier's stock: a new lot (awaiting its quality check) from their own produce, and the
   * plan becomes HARVESTED. Used by the status update and by Receive under My stocks → Incoming.
   */
  async harvest(
    tx: Prisma.TransactionClient,
    user: User,
    id: string,
    quantity: number | undefined,
    date: string,
    note?: string,
    confirmShortfall = false,
  ): Promise<{ lotId: string; lotCode: string }> {
    await lockRow(tx, "produce_plans", id);
    // Its posts on the market are locked too (as accepting a request does), so what they sold and have left can't
    // change while the harvest is set aside for them.
    for (const o of await tx.produceOffer.findMany({ where: { producePlanId: id, status: "OPEN" }, select: { id: true }, orderBy: { id: "asc" } })) {
      await lockRow(tx, "produce_offers", o.id);
    }
    const plan = await tx.producePlan.findFirst({
      where: { id, userId: user.id },
      include: { offers: { select: { id: true, status: true, taken: true, available: true }, orderBy: { createdAt: "asc" } } },
    });
    if (!plan) throw new NotFoundException("Produce plan not found.");
    if (plan.status === "FAILED") throw new BadRequestException("This crop failed. Move it back to Growing first if it was harvested after all.");
    const harvested = quantity !== undefined ? new Prisma.Decimal(quantity) : plan.expectedQuantity;
    // Buyers and sellers already bought part of this harvest. A smaller harvest than that is a real problem for them,
    // so the farmer confirms it knowingly; the deals are then flagged SHORTFALL for both sides (nothing is cancelled).
    const committed = planTakenMilli(plan.offers);
    if (milli(harvested.toNumber()) < committed && !confirmShortfall) {
      throw new ConflictException(
        `You sold ${committed / 1000} ${plan.unit} of this crop before harvest but are harvesting ${harvested.toNumber()} ${plan.unit}. ` +
          "Confirm the shortfall to go ahead; your buyers will see their deals are at risk.",
      );
    }
    // The harvest is stock now. Drafts close; posts on the market move into the lot below (see D5/D20).
    for (const o of plan.offers.filter((o) => o.status === "DRAFT")) {
      await tx.produceOffer.update({ where: { id: o.id }, data: { status: "CLOSED", autoClosed: false, closedAt: new Date() } });
    }
    const { count } = await tx.producePlan.updateMany({
      where: { id, status: { in: [...GROWING_STATUSES] } },
      data: {
        status: "HARVESTED",
        harvestedQuantity: harvested,
        harvestedAt: toDate(date),
        statusNote: note ?? null,
        statusUpdatedAt: new Date(),
      },
    });
    if (count === 0) throw new ConflictException("This crop was already harvested.");
    if (milli(harvested.toNumber()) < committed) await this.tellRequesters(tx, user, id, "CROP_SHORT", ["ACCEPTED"], note);
    const lot = await this.stockLots.createLot(tx, {
      userId: user.id,
      source: { producePlanId: plan.id },
      productId: plan.productId,
      productName: plan.productName,
      unit: plan.unit,
      supplierName: fullName(user),
      quantity: harvested,
      stockedAt: toDate(date),
      notes: plan.location ? `Harvested from ${plan.location}` : null,
    });
    // Posts on the market keep selling, now from the lot (Market → Stocks): what's left of the harvest after the deals
    // already made on this crop is set aside for them, oldest post first. A post nothing is left for closes, as before
    // (accepted deals stay, and are filled from the lot like any order).
    const stocked = { id: lot.id, code: lot.code, supplierName: fullName(user), stockedAt: toDate(date) };
    let free = Math.max(0, milli(harvested.toNumber()) - committed);
    for (const o of plan.offers.filter((o) => o.status === "OPEN")) {
      const setAside = Math.min(milli(o.available.toNumber()), free);
      if (setAside > 0) {
        free -= setAside;
        await this.stockLots.moveOfferIntoLot(tx, stocked, o.id, new Prisma.Decimal(setAside).div(1000));
      } else {
        await this.offerSync.cancelPending(tx, o.id);
        await tx.produceOffer.update({ where: { id: o.id }, data: { status: "CLOSED", autoClosed: false, closedAt: new Date() } });
      }
    }
    return { lotId: lot.id, lotCode: lot.code };
  }

  /** Tells those who asked for this crop, and still count on it, that it failed or came in short. */
  private async tellRequesters(
    tx: Prisma.TransactionClient,
    supplier: User,
    planId: string,
    type: "CROP_FAILED" | "CROP_SHORT",
    statuses: ("PENDING" | "ACCEPTED")[],
    note?: string,
  ) {
    const rows = await tx.offerRequest.findMany({
      where: { offer: { producePlanId: planId }, status: { in: statuses } },
      include: {
        requester: { select: { role: true } },
        supplyRequest: {
          select: { order: { select: { status: true } }, piece: { select: { status: true } }, supply: { select: { status: true } } },
        },
      },
    });
    const waiting = rows.filter(
      (r) => r.status === "PENDING" || !isDealOver({ purpose: purposeOf(r), receivedAt: r.receivedAt, ...r.supplyRequest }),
    );
    await notify(
      tx,
      ...waiting.map((r) => ({
        userId: r.requesterId,
        type,
        target: "MY_REQUEST" as const,
        targetId: r.id,
        actor: supplier,
        note: note || null,
        ...factsOf(r),
      })),
    );
  }

  /** Deletes a plan that no one has requested. Its drafts and offers on the market go with it. */
  async remove(user: User, id: string): Promise<void> {
    const plan = await this.mine(user, id);
    if (plan.status === "HARVESTED") throw new BadRequestException("This crop is harvested; its stock is under My stocks.");
    if (plan.offers.some((o) => o.requests.length)) {
      throw new BadRequestException("Someone has requested this produce on the market. Mark the crop failed instead.");
    }
    await this.prisma.$transaction([
      this.prisma.produceOffer.deleteMany({ where: { producePlanId: id, userId: user.id } }),
      this.prisma.producePlan.delete({ where: { id } }),
    ]);
  }

  private async mine(user: User, id: string): Promise<PlanRow> {
    const row = await this.prisma.producePlan.findFirst({ where: { id, userId: user.id }, include: PLAN_INCLUDE });
    if (!row) throw new NotFoundException("Produce plan not found.");
    return row;
  }

  /** The supplier's product of the same name (any case), so plans and their lots group by product. */
  private productFor(user: User, name: string) {
    return this.prisma.product.findFirst({
      where: { userId: user.id, name: { equals: name, mode: "insensitive" } },
      select: { id: true, category: { select: { name: true } } },
    });
  }
}
