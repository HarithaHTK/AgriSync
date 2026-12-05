import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, type User } from "../generated/prisma/client.js";
import { toDate, toIso } from "../consumption/consumption.rollup.js";
import { OfferSyncService } from "../offers/offer-sync.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { StockLotsService } from "../stock/stock-lots.service.js";
import { milli } from "../supply-demand/demand.mapper.js";
import type {
  CreateProducePlanDto,
  ProducePlanDto,
  ProducePlanStatusName,
  UpdateProducePlanDto,
  UpdateProducePlanStatusDto,
} from "./dto/produce-plan.dto.js";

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
    notes: p.notes,
    status: p.status,
    statusNote: p.statusNote,
    statusUpdatedAt: p.statusUpdatedAt?.toISOString() ?? null,
    harvestedQuantity: p.harvestedQuantity?.toNumber() ?? null,
    harvestedAt: p.harvestedAt ? toIso(p.harvestedAt) : null,
    lot: p.stockLot ? { id: p.stockLot.id, code: p.stockLot.code } : null,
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

  async create(user: User, dto: CreateProducePlanDto): Promise<ProducePlanDto> {
    checkHarvestDates(dto.harvestFrom, dto.harvestUntil, dto.plantingDate);
    const product = await this.productFor(user, dto.product);
    const row = await this.prisma.producePlan.create({
      data: {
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
    return toPlanDto(row);
  }

  async update(user: User, id: string, dto: UpdateProducePlanDto): Promise<ProducePlanDto> {
    const plan = await this.mine(user, id);
    if (plan.status === "HARVESTED") throw new BadRequestException("This crop is harvested; its stock is under My stocks.");
    if (dto.unit !== undefined && dto.unit !== plan.unit && plan.offers.length) {
      throw new BadRequestException("This plan is on the market, so its unit can't change.");
    }
    const offered = Math.max(0, ...plan.offers.filter((o) => o.status !== "CLOSED").map((o) => milli(o.quantity.toNumber())));
    if (dto.expectedQuantity !== undefined && milli(dto.expectedQuantity) < offered) {
      throw new BadRequestException(`You offer ${offered / 1000} ${plan.unit} on the market; expect at least that much, or lower the offer first.`);
    }
    const from = dto.harvestFrom ?? toIso(plan.harvestFrom);
    const until = dto.harvestUntil !== undefined ? dto.harvestUntil : plan.harvestUntil ? toIso(plan.harvestUntil) : null;
    const planting = dto.plantingDate !== undefined ? dto.plantingDate : plan.plantingDate ? toIso(plan.plantingDate) : null;
    checkHarvestDates(from, until, planting);
    const product = dto.product !== undefined && dto.product !== plan.productName ? await this.productFor(user, dto.product) : undefined;

    const row = await this.prisma.producePlan.update({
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
    return toPlanDto(row);
  }

  /** Moves the crop on (or back). HARVESTED puts the harvest into stock as a lot; FAILED closes its offers. */
  async setStatus(user: User, id: string, dto: UpdateProducePlanStatusDto): Promise<ProducePlanDto> {
    const plan = await this.mine(user, id);
    if (plan.status === "HARVESTED") throw new BadRequestException("This crop is already harvested.");
    const date = dto.date ?? today();

    await this.prisma.$transaction(async (tx) => {
      if (dto.status === "HARVESTED") {
        await this.harvest(tx, user, id, dto.harvestedQuantity, date, dto.note);
        return;
      }
      if (dto.status === "FAILED") {
        // Off the market: pending requests are cancelled; accepted ones stay as orders for the supplier to handle.
        for (const o of plan.offers.filter((o) => o.status === "OPEN")) {
          await this.offerSync.cancelPending(tx, o.id);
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
  ): Promise<{ lotId: string; lotCode: string }> {
    const plan = await tx.producePlan.findFirst({ where: { id, userId: user.id } });
    if (!plan) throw new NotFoundException("Produce plan not found.");
    if (plan.status === "FAILED") throw new BadRequestException("This crop failed. Move it back to Growing first if it was harvested after all.");
    const harvested = quantity !== undefined ? new Prisma.Decimal(quantity) : plan.expectedQuantity;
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
    return { lotId: lot.id, lotCode: lot.code };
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
