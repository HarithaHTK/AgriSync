import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, type User } from "../generated/prisma/client.js";
import { normalizeStart, type Period, periodEnd, toDate, toIso } from "../consumption/consumption.rollup.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type {
  CreateDemandDto,
  DemandDto,
  DemandFulfillmentName,
  DemandStatusName,
  ListDemandsQueryDto,
  UpdateDemandDto,
} from "./dto/demand.dto.js";
import type { CreateSupplyDto, ListSuppliesQueryDto, SupplyDto, UpdateSupplyDto } from "./dto/supply.dto.js";

const DEMAND_INCLUDE = {
  product: { select: { category: { select: { name: true } } } },
  portions: { orderBy: { dueDate: "asc" } },
  supplies: { select: { quantity: true, portionId: true } },
} as const satisfies Prisma.DemandInclude;
type DemandRow = Prisma.DemandGetPayload<{ include: typeof DEMAND_INCLUDE }>;

const SUPPLY_INCLUDE = {
  demand: { select: { productName: true, unit: true } },
  portion: { select: { dueDate: true } },
} as const satisfies Prisma.SupplyInclude;
type SupplyRow = Prisma.SupplyGetPayload<{ include: typeof SUPPLY_INCLUDE }>;

/** Quantities have 3 decimals; compare them as whole thousandths to avoid float error. */
const milli = (n: number) => Math.round(n * 1000);
const fromMilli = (n: number) => n / 1000;

function statusOf(quantity: number, supplied: number): DemandStatusName {
  const [q, s] = [milli(quantity), milli(supplied)];
  if (s === 0) return "PENDING";
  if (s < q) return "PARTIAL";
  return s === q ? "FULFILLED" : "OVER";
}

function toDemandDto(d: DemandRow): DemandDto {
  const quantity = d.quantity.toNumber();
  const suppliedBy = new Map<string | null, number>();
  let total = 0;
  for (const s of d.supplies) {
    const q = milli(s.quantity.toNumber());
    total += q;
    suppliedBy.set(s.portionId, (suppliedBy.get(s.portionId) ?? 0) + q);
  }
  const start = toIso(d.periodStart);
  return {
    id: d.id,
    productId: d.productId,
    product: d.productName,
    category: d.product?.category?.name ?? null,
    period: d.period,
    periodStart: start,
    periodEnd: periodEnd(d.period, start),
    quantity,
    unit: d.unit,
    fulfillment: d.fulfillment,
    portions: d.portions.map((p) => ({
      id: p.id,
      dueDate: toIso(p.dueDate),
      quantity: p.quantity.toNumber(),
      supplied: fromMilli(suppliedBy.get(p.id) ?? 0),
    })),
    notes: d.notes,
    supplied: fromMilli(total),
    status: statusOf(quantity, fromMilli(total)),
    createdAt: d.createdAt.toISOString(),
  };
}

const toSupplyDto = (s: SupplyRow): SupplyDto => ({
  id: s.id,
  demandId: s.demandId,
  portionId: s.portionId,
  portionDueDate: s.portion ? toIso(s.portion.dueDate) : null,
  product: s.demand.productName,
  unit: s.demand.unit,
  supplierName: s.supplierName,
  date: toIso(s.date),
  quantity: s.quantity.toNumber(),
  unitPrice: s.unitPrice?.toNumber() ?? null,
  notes: s.notes,
  createdAt: s.createdAt.toISOString(),
});

const isRealDate = (iso: string) => !Number.isNaN(toDate(iso).getTime()) && toIso(toDate(iso)) === iso;

interface DemandShape {
  period: Period;
  date: string;
  quantity: number;
  fulfillment: DemandFulfillmentName;
  portions: { dueDate: string; quantity: number }[];
}

/**
 * Checks a demand as it will be saved and returns its normalized period start and the portions to store.
 * DAILY demands are always filled at once. PORTIONS need ≥1 portion, one per day, inside the period, adding up.
 */
function checkDemand(d: DemandShape): { periodStart: string; portions: { dueDate: string; quantity: number }[] } {
  if (!isRealDate(d.date)) throw new BadRequestException("Choose a valid date.");
  const periodStart = normalizeStart(d.period, d.date);
  if (d.fulfillment === "AT_ONCE") return { periodStart, portions: [] };
  if (d.period === "DAILY") throw new BadRequestException("A daily demand is filled at once; portions are for weekly or monthly demands.");
  if (!d.portions.length) throw new BadRequestException("Add at least one portion, or choose to fill it at once.");

  const end = periodEnd(d.period, periodStart);
  const seen = new Set<string>();
  for (const p of d.portions) {
    if (!isRealDate(p.dueDate)) throw new BadRequestException("Choose a valid date for each portion.");
    if (p.dueDate < periodStart || p.dueDate > end) {
      throw new BadRequestException(`Each portion's day must be within the period (${periodStart} to ${end}).`);
    }
    if (seen.has(p.dueDate)) throw new BadRequestException(`Two portions are on ${p.dueDate}; combine them into one.`);
    seen.add(p.dueDate);
  }
  const allocated = d.portions.reduce((n, p) => n + milli(p.quantity), 0);
  if (allocated !== milli(d.quantity)) {
    throw new BadRequestException(
      `Portions add up to ${fromMilli(allocated)}, but the demand is ${d.quantity}. Make them add up to the total.`,
    );
  }
  return { periodStart, portions: [...d.portions].sort((a, b) => a.dueDate.localeCompare(b.dueDate)) };
}

/** Each buyer/seller's demands and the supplies recorded against them. Every query is scoped to the caller. */
@Injectable()
export class SupplyDemandService {
  constructor(private readonly prisma: PrismaService) {}

  // ---- Demands ----

  async listDemands(user: User, query: ListDemandsQueryDto): Promise<DemandDto[]> {
    const rows = await this.prisma.demand.findMany({
      where: { userId: user.id, ...(query.period ? { period: query.period } : {}) },
      orderBy: [{ periodStart: "desc" }, { productName: "asc" }],
      include: DEMAND_INCLUDE,
    });
    return rows.map(toDemandDto);
  }

  async createDemand(user: User, dto: CreateDemandDto): Promise<DemandDto> {
    const product = await this.prisma.product.findFirst({ where: { id: dto.productId, userId: user.id }, select: { name: true } });
    if (!product) throw new BadRequestException("Choose one of your products.");
    const { periodStart, portions } = checkDemand({ ...dto, portions: dto.portions ?? [] });

    const created = await this.prisma.demand.create({
      data: {
        userId: user.id,
        productId: dto.productId,
        productName: product.name,
        period: dto.period,
        periodStart: toDate(periodStart),
        quantity: dto.quantity,
        unit: dto.unit,
        fulfillment: dto.fulfillment,
        notes: dto.notes || null,
        portions: { create: portions.map((p) => ({ dueDate: toDate(p.dueDate), quantity: p.quantity })) },
      },
      include: DEMAND_INCLUDE,
    });
    return toDemandDto(created);
  }

  /** Portions are matched by day: kept days are updated (so their supplies stay linked), others removed or added. */
  async updateDemand(user: User, id: string, dto: UpdateDemandDto): Promise<DemandDto> {
    const existing = await this.prisma.demand.findFirst({ where: { id, userId: user.id }, include: { portions: true } });
    if (!existing) throw new NotFoundException("Demand not found.");

    const current: DemandShape = {
      period: dto.period ?? existing.period,
      date: dto.date ?? toIso(existing.periodStart),
      quantity: dto.quantity ?? existing.quantity.toNumber(),
      fulfillment: dto.fulfillment ?? existing.fulfillment,
      portions:
        dto.portions ?? existing.portions.map((p) => ({ dueDate: toIso(p.dueDate), quantity: p.quantity.toNumber() })),
    };
    const { periodStart, portions } = checkDemand(current);

    const byDay = new Map(existing.portions.map((p) => [toIso(p.dueDate), p.id]));
    const keep = new Set(portions.map((p) => p.dueDate));
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.demandPortion.deleteMany({
        where: { demandId: id, id: { in: existing.portions.filter((p) => !keep.has(toIso(p.dueDate))).map((p) => p.id) } },
      });
      for (const p of portions) {
        const portionId = byDay.get(p.dueDate);
        if (portionId) await tx.demandPortion.update({ where: { id: portionId }, data: { quantity: p.quantity } });
        else await tx.demandPortion.create({ data: { demandId: id, dueDate: toDate(p.dueDate), quantity: p.quantity } });
      }
      return tx.demand.update({
        where: { id },
        data: {
          period: current.period,
          periodStart: toDate(periodStart),
          quantity: current.quantity,
          fulfillment: current.fulfillment,
          ...(dto.unit ? { unit: dto.unit } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes || null } : {}),
        },
        include: DEMAND_INCLUDE,
      });
    });
    return toDemandDto(updated);
  }

  async removeDemand(user: User, id: string): Promise<void> {
    const { count } = await this.prisma.demand.deleteMany({ where: { id, userId: user.id } });
    if (!count) throw new NotFoundException("Demand not found.");
  }

  // ---- Supplies ----

  async listSupplies(user: User, query: ListSuppliesQueryDto): Promise<SupplyDto[]> {
    const rows = await this.prisma.supply.findMany({
      where: { userId: user.id, ...(query.demandId ? { demandId: query.demandId } : {}) },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      include: SUPPLY_INCLUDE,
    });
    return rows.map(toSupplyDto);
  }

  /** Validates a supply day; rejects impossible dates and future days. */
  private supplyDay(date: string): Date {
    if (!isRealDate(date)) throw new BadRequestException("Choose a valid date.");
    if (date > toIso(new Date())) throw new BadRequestException("You can't record a supply for a future day.");
    return toDate(date);
  }

  /**
   * A demand filled in portions needs every supply tied to one of its portions (several suppliers can share
   * a portion). `undefined` on an edit keeps the current portion.
   */
  private async checkPortion(demand: { id: string; fulfillment: DemandFulfillmentName }, portionId: string | null | undefined) {
    if (portionId === undefined) return;
    if (!portionId) {
      if (demand.fulfillment === "PORTIONS") throw new BadRequestException("Choose which portion this supply is for.");
      return;
    }
    const portion = await this.prisma.demandPortion.findFirst({ where: { id: portionId, demandId: demand.id }, select: { id: true } });
    if (!portion) throw new BadRequestException("Choose one of the demand's portions.");
  }

  async createSupply(user: User, dto: CreateSupplyDto): Promise<SupplyDto> {
    const demand = await this.prisma.demand.findFirst({
      where: { id: dto.demandId, userId: user.id },
      select: { id: true, fulfillment: true },
    });
    if (!demand) throw new BadRequestException("Choose one of your demands.");
    const date = this.supplyDay(dto.date);
    await this.checkPortion(demand, dto.portionId ?? null);

    const created = await this.prisma.supply.create({
      data: {
        userId: user.id,
        demandId: dto.demandId,
        portionId: dto.portionId ?? null,
        supplierName: dto.supplierName,
        date,
        quantity: dto.quantity,
        unitPrice: dto.unitPrice ?? null,
        notes: dto.notes || null,
      },
      include: SUPPLY_INCLUDE,
    });
    return toSupplyDto(created);
  }

  async updateSupply(user: User, id: string, dto: UpdateSupplyDto): Promise<SupplyDto> {
    const existing = await this.prisma.supply.findFirst({
      where: { id, userId: user.id },
      select: { demand: { select: { id: true, fulfillment: true } } },
    });
    if (!existing) throw new NotFoundException("Supply not found.");
    await this.checkPortion(existing.demand, dto.portionId);

    const { date, notes, ...fields } = dto;
    const updated = await this.prisma.supply.update({
      where: { id },
      data: {
        ...fields,
        ...(date ? { date: this.supplyDay(date) } : {}),
        ...(notes !== undefined ? { notes: notes || null } : {}),
      },
      include: SUPPLY_INCLUDE,
    });
    return toSupplyDto(updated);
  }

  async removeSupply(user: User, id: string): Promise<void> {
    const { count } = await this.prisma.supply.deleteMany({ where: { id, userId: user.id } });
    if (!count) throw new NotFoundException("Supply not found.");
  }
}
