import { lockRow } from "../common/lock.js";
import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, type User } from "../generated/prisma/client.js";
import { normalizeStart, type Period, periodEnd, toDate, toIso } from "../consumption/consumption.rollup.js";
import { FeedService } from "../feed/feed.service.js";
import { OfferSyncService } from "../offers/offer-sync.service.js";
import { type PriceKey, PricesService } from "../prices/prices.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { StockLotsService } from "../stock/stock-lots.service.js";
import { DEMAND_INCLUDE, fromMilli, milli, toDemandDto } from "./demand.mapper.js";
import type {
  CreateDemandDto,
  DemandDto,
  DemandFulfillmentName,
  ListDemandsQueryDto,
  UpdateDemandDto,
} from "./dto/demand.dto.js";
import type {
  CreateSupplyDto,
  ListSuppliesQueryDto,
  SupplyDto,
  SupplyStatusName,
  UpdateSupplyDto,
  UpdateSupplyStatusDto,
} from "./dto/supply.dto.js";
import { tellSupplier } from "../notifications/supply-events.js";

const SUPPLY_INCLUDE = {
  demand: { select: { productId: true, productName: true, unit: true, period: true, periodStart: true } },
  portion: { select: { dueDate: true } },
  request: { select: { id: true } },
} as const satisfies Prisma.SupplyInclude;
type SupplyRow = Prisma.SupplyGetPayload<{ include: typeof SUPPLY_INCLUDE }>;

const toSupplyDto = (s: SupplyRow): SupplyDto => ({
  id: s.id,
  demandId: s.demandId,
  portionId: s.portionId,
  portionDueDate: s.portion ? toIso(s.portion.dueDate) : null,
  productId: s.demand.productId,
  product: s.demand.productName,
  unit: s.demand.unit,
  demandPeriod: s.demand.period,
  demandPeriodStart: toIso(s.demand.periodStart),
  demandPeriodEnd: periodEnd(s.demand.period, toIso(s.demand.periodStart)),
  supplierName: s.supplierName,
  traderId: s.traderId,
  date: toIso(s.date),
  quantity: s.quantity.toNumber(),
  unitPrice: s.unitPrice?.toNumber() ?? null,
  notes: s.notes,
  status: s.status,
  consumptionRecordId: s.consumptionRecordId,
  requestId: s.request?.id ?? null,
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
  // Weekly demands cover any 7 days starting on the chosen day; daily and monthly ones are normalized as usual.
  const periodStart = d.period === "WEEKLY" ? d.date : normalizeStart(d.period, d.date);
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

/** Each buyer's demands and the supplies recorded against them. Every query is scoped to the caller. */
@Injectable()
export class SupplyDemandService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly prices: PricesService,
    private readonly feed: FeedService,
    private readonly offers: OfferSyncService,
    private readonly stockLots: StockLotsService,
  ) {}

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
      // Sellers already committed to part of this demand (accepted requests, agreed or supplied): it can't be cut below that.
      await lockRow(tx, "demands", id);
      const supplies = await tx.supply.findMany({
        where: { demandId: id, status: { not: "CANCELLED" } },
        select: { quantity: true, status: true, request: { select: { id: true } }, fromTrade: { select: { id: true } } },
      });
      const committed = supplies
        .filter((x) => x.status !== "PENDING" || x.request || x.fromTrade)
        .reduce((n, x) => n + milli(x.quantity.toNumber()), 0);
      if (milli(current.quantity) < committed) {
        throw new BadRequestException(
          `Sellers are already committed to ${committed / 1000} ${existing.unit} of this demand; it can't go below that. Cancel a supply first.`,
        );
      }
      await tx.demandPortion.deleteMany({
        where: { demandId: id, id: { in: existing.portions.filter((p) => !keep.has(toIso(p.dueDate))).map((p) => p.id) } },
      });
      for (const p of portions) {
        const portionId = byDay.get(p.dueDate);
        if (portionId) await tx.demandPortion.update({ where: { id: portionId }, data: { quantity: p.quantity } });
        else await tx.demandPortion.create({ data: { demandId: id, dueDate: toDate(p.dueDate), quantity: p.quantity } });
      }
      await tx.demand.update({
        where: { id },
        data: {
          period: current.period,
          periodStart: toDate(periodStart),
          quantity: current.quantity,
          fulfillment: current.fulfillment,
          ...(dto.unit ? { unit: dto.unit } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes || null } : {}),
        },
      });
      await this.feed.syncDemand(tx, id);
      return tx.demand.findUniqueOrThrow({ where: { id }, include: DEMAND_INCLUDE });
    });
    return toDemandDto(updated);
  }

  async removeDemand(user: User, id: string): Promise<void> {
    const existing = await this.prisma.demand.findFirst({ where: { id, userId: user.id }, select: { id: true } });
    if (!existing) throw new NotFoundException("Demand not found.");
    await this.prisma.$transaction(async (tx) => {
      await lockRow(tx, "demands", id);
      // A seller is still working on an order for it: the buyer cancels that supply first (which tells the seller).
      const live = await tx.sellerOrder.count({
        where: { request: { demandId: id, supply: { status: { notIn: ["CANCELLED", "SUPPLIED"] } } }, status: { in: ["IN_PROGRESS", "READY"] } },
      });
      if (live) throw new BadRequestException("A seller is working on an order for this demand. Cancel that supply first, then delete the demand.");
      await this.stockLots.assertDemandUntouched(tx, id);
      // The feed post (if any) closes as withdrawn and stays; its demand link is cleared by the FK.
      await this.feed.withdrawForDemand(tx, id);
      // Offers with deals on it get that quantity back once its supplies are gone.
      const offerIds = await this.offers.offersForDemand(tx, id);
      await tx.demand.delete({ where: { id } });
      await this.offers.syncOffers(tx, offerIds);
    });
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

  /** Validates a YYYY-MM-DD day. Expected supplies may be in the future; delivered (SUPPLIED) ones can't. */
  private supplyDay(date: string, delivered: boolean): Date {
    if (!isRealDate(date)) throw new BadRequestException("Choose a valid date.");
    if (delivered && date > toIso(new Date())) {
      throw new BadRequestException("A supply can't be marked supplied on a future day. Choose today or earlier.");
    }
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

  /** A chosen trader must be in the user's own list. `undefined` on an edit keeps the current one. */
  private async checkTrader(userId: string, traderId: string | null | undefined) {
    if (!traderId) return;
    const found = await this.prisma.trader.findFirst({ where: { id: traderId, ownerId: userId }, select: { id: true } });
    if (!found) throw new BadRequestException("Choose one of your traders.");
  }

  /**
   * Checks that a supply for `demandId` (and portion) fits one of the user's own demands: same unit, the right portion,
   * and no more than it still needs. Used before linking a buying request to a seller's stock demand.
   */
  async checkDemandTarget(
    db: Prisma.TransactionClient,
    userId: string,
    v: { demandId: string; portionId: string | null; unit: string; quantity: number },
  ): Promise<void> {
    const row = await db.demand.findFirst({ where: { id: v.demandId, userId }, include: DEMAND_INCLUDE });
    if (!row) throw new BadRequestException("Choose one of your demands.");
    if (row.unit !== v.unit) throw new BadRequestException(`That demand is in ${row.unit}. Use the same unit.`);
    const demand = toDemandDto(row);
    if (demand.fulfillment === "PORTIONS") {
      if (!v.portionId) throw new BadRequestException("Choose which portion of the demand this is for.");
      if (!demand.portions.some((p) => p.id === v.portionId)) throw new BadRequestException("Choose one of the demand's portions.");
    } else if (v.portionId) {
      throw new BadRequestException("This demand isn't split into portions.");
    }
    const portion = v.portionId ? demand.portions.find((p) => p.id === v.portionId)! : null;
    const needed = fromMilli(Math.max(0, milli(portion ? portion.quantity : demand.quantity) - milli(portion ? portion.committed : demand.committed)));
    if (milli(v.quantity) > milli(needed)) {
      throw new BadRequestException(`${portion ? "That portion" : "That demand"} still needs ${needed} ${row.unit}; use that much or less.`);
    }
  }

  /**
   * Adds a PENDING supply to one of the user's demands from a deal made elsewhere (an off-market buying request, or a
   * stock purchase linked to the demand later), inside `tx`, and keeps the demand's market post in step.
   */
  async createLinkedSupply(
    tx: Prisma.TransactionClient,
    userId: string,
    v: {
      demandId: string;
      portionId: string | null;
      supplierName: string;
      traderId: string | null;
      date: Date;
      quantity: Prisma.Decimal | number;
      unitPrice: Prisma.Decimal | number | null;
      notes: string | null;
    },
  ): Promise<string> {
    await this.checkDemandTarget(tx, userId, { demandId: v.demandId, portionId: v.portionId, unit: (await tx.demand.findUniqueOrThrow({ where: { id: v.demandId }, select: { unit: true } })).unit, quantity: Number(v.quantity) });
    const row = await tx.supply.create({
      data: {
        userId,
        demandId: v.demandId,
        portionId: v.portionId,
        supplierName: v.supplierName,
        traderId: v.traderId,
        date: v.date,
        quantity: v.quantity,
        unitPrice: v.unitPrice,
        notes: v.notes,
      },
      select: { id: true },
    });
    await this.feed.syncDemand(tx, v.demandId);
    await this.offers.syncForDemand(tx, v.demandId);
    return row.id;
  }

  /** New supplies are expected deliveries: they start PENDING and may be dated in the future. */
  async createSupply(user: User, dto: CreateSupplyDto): Promise<SupplyDto> {
    const demand = await this.prisma.demand.findFirst({
      where: { id: dto.demandId, userId: user.id },
      select: { id: true, fulfillment: true, productName: true, unit: true },
    });
    if (!demand) throw new BadRequestException("Choose one of your demands.");
    const date = this.supplyDay(dto.date, false);
    await this.checkPortion(demand, dto.portionId ?? null);
    await this.checkTrader(user.id, dto.traderId);

    const created = await this.prisma.$transaction(async (tx) => {
      const traderId = dto.traderId ?? (await this.traderByName(tx, user.id, dto.supplierName));
      const row = await tx.supply.create({
        data: {
          userId: user.id,
          demandId: dto.demandId,
          portionId: dto.portionId ?? null,
          supplierName: dto.supplierName,
          traderId,
          date,
          quantity: dto.quantity,
          unitPrice: dto.unitPrice ?? null,
          notes: dto.notes || null,
          status: "PENDING",
        },
        include: SUPPLY_INCLUDE,
      });
      // Added by hand: it's also a buying request (shown as Manual) whose status follows this supply.
      await tx.tradeRequest.create({
        data: {
          sellerId: user.id,
          traderId,
          direction: "BUY",
          productName: demand.productName,
          unit: demand.unit,
          quantity: row.quantity,
          unitPrice: row.unitPrice,
          date: row.date,
          notes: row.notes,
          demandId: row.demandId,
          portionId: row.portionId,
          supplyId: row.id,
          fromSupply: true,
        },
      });
      await this.feed.syncDemand(tx, dto.demandId);
      return row;
    });
    return toSupplyDto(created);
  }

  /** The owner's trader with this name (case-insensitive), or a new name-only one. */
  private async traderByName(tx: Prisma.TransactionClient, ownerId: string, name: string): Promise<string> {
    const found = await tx.trader.findFirst({ where: { ownerId, name: { equals: name.trim(), mode: "insensitive" } }, select: { id: true } });
    return found?.id ?? (await tx.trader.create({ data: { ownerId, name: name.trim() }, select: { id: true } })).id;
  }

  /**
   * Keeps the buying request a supply came from in step with the supply's status. One added by hand follows it
   * fully (Pending, Accepted, Received, Cancelled); one accepted from a request records receipt or cancellation.
   */
  private async syncTradeRequest(tx: Prisma.TransactionClient, supplyId: string, status: SupplyStatusName) {
    const req = await tx.tradeRequest.findUnique({ where: { supplyId }, select: { id: true, fromSupply: true, status: true, decidedAt: true } });
    if (!req) return;
    const now = new Date();
    if (req.fromSupply) {
      const next =
        status === "PENDING"
          ? { status: "PENDING" as const, decidedAt: null, receivedAt: null }
          : status === "AGREED"
            ? { status: "ACCEPTED" as const, decidedAt: req.decidedAt ?? now, receivedAt: null }
            : status === "SUPPLIED"
              ? { status: "ACCEPTED" as const, decidedAt: req.decidedAt ?? now, receivedAt: now }
              : { status: "CANCELLED" as const, decidedAt: req.decidedAt ?? now, receivedAt: null };
      await tx.tradeRequest.update({ where: { id: req.id }, data: next });
    } else if (req.status === "ACCEPTED" || req.status === "CANCELLED") {
      await tx.tradeRequest.update({
        where: { id: req.id },
        data:
          status === "CANCELLED"
            ? { status: "CANCELLED", receivedAt: null }
            : { status: "ACCEPTED", receivedAt: status === "SUPPLIED" ? now : null },
      });
    }
  }

  /** Edits the details. A SUPPLIED supply keeps its consumption record (and that day's price) in step. */
  async updateSupply(user: User, id: string, dto: UpdateSupplyDto): Promise<SupplyDto> {
    const existing = await this.prisma.supply.findFirst({
      where: { id, userId: user.id },
      include: { demand: { select: { id: true, fulfillment: true } } },
    });
    if (!existing) throw new NotFoundException("Supply not found.");
    await this.checkPortion(existing.demand, dto.portionId);
    await this.checkTrader(user.id, dto.traderId);
    const delivered = existing.status === "SUPPLIED";
    if (delivered && dto.unitPrice === null) {
      throw new BadRequestException("A supplied supply needs a unit price. Change its status first to remove the price.");
    }

    const { date, notes, ...fields } = dto;
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.supply.update({
        where: { id },
        data: {
          ...fields,
          ...(date ? { date: this.supplyDay(date, delivered) } : {}),
          ...(notes !== undefined ? { notes: notes || null } : {}),
        },
        include: SUPPLY_INCLUDE,
      });
      if (delivered && existing.consumptionRecordId) {
        const record = await tx.consumptionRecord.update({
          where: { id: existing.consumptionRecordId },
          data: {
            periodStart: row.date,
            quantity: row.quantity,
            amountSpent: amountOf(row.quantity, row.unitPrice!),
          },
        });
        await this.prices.syncFromConsumption(tx, user.id, priceKeys(record.productId, [existing.date, row.date]));
      }
      if (delivered) await this.stockLots.syncFromSupply(tx, row);
      // A supply added by hand keeps its Manual buying request in step.
      await tx.tradeRequest.updateMany({
        where: { supplyId: id, fromSupply: true },
        data: {
          quantity: row.quantity,
          unitPrice: row.unitPrice,
          date: row.date,
          notes: row.notes,
          portionId: row.portionId,
          ...(row.traderId ? { traderId: row.traderId } : {}),
        },
      });
      await this.feed.syncDemand(tx, existing.demandId);
      return row;
    });
    return toSupplyDto(updated);
  }

  /**
   * Changes a supply's status. Marking it SUPPLIED records a daily consumption record from it (quantity ×
   * unit price) and logs that day's price; moving it away from SUPPLIED removes that record again.
   */
  async updateSupplyStatus(user: User, id: string, dto: UpdateSupplyStatusDto): Promise<SupplyDto> {
    const existing = await this.prisma.supply.findFirst({
      where: { id, userId: user.id },
      include: { demand: { select: { productId: true, productName: true, unit: true } } },
    });
    if (!existing) throw new NotFoundException("Supply not found.");

    const toSupplied = dto.status === "SUPPLIED";
    const wasSupplied = existing.status === "SUPPLIED";
    if (toSupplied && wasSupplied) {
      if (dto.date === undefined && dto.unitPrice === undefined) return this.oneSupply(id);
      return this.updateSupply(user, id, { date: dto.date, unitPrice: dto.unitPrice });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await this.applySupplyStatus(tx, user.id, existing, dto);
      if (toSupplied) await tellSupplier(tx, id, "RECEIVED", user);
      else if (dto.status === "CANCELLED" && existing.status !== "CANCELLED") await tellSupplier(tx, id, "SUPPLY_CANCELLED", user);
      return row;
    });
    return toSupplyDto(updated);
  }

  /**
   * Moves a supply (of buyer `userId`) to a new status inside `tx`, keeping its consumption record, that day's
   * price and the feed post in step. Used by the buyer's status change and by a seller delivering an order.
   * `existing` must not already be SUPPLIED when moving to SUPPLIED.
   */
  async applySupplyStatus(
    tx: Prisma.TransactionClient,
    userId: string,
    existing: Prisma.SupplyGetPayload<{ include: { demand: { select: { productId: true; productName: true; unit: true } } } }>,
    dto: UpdateSupplyStatusDto,
  ): Promise<SupplyRow> {
    const toSupplied = dto.status === "SUPPLIED";
    const wasSupplied = existing.status === "SUPPLIED";
    const unitPrice = dto.unitPrice ?? existing.unitPrice?.toNumber() ?? null;
    if (toSupplied && unitPrice === null) throw new BadRequestException("Enter the unit price to mark this supply as supplied.");
    const date = toSupplied ? this.supplyDay(dto.date ?? toIso(existing.date), true) : existing.date;

    let consumptionRecordId: string | null = existing.consumptionRecordId;
    // Buyers consume what's supplied (consumption record and that day's price); a seller's stock demand just gets a lot.
    const owner = await tx.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (toSupplied && owner?.role === "BUYER") {
      const record = await tx.consumptionRecord.create({
        data: {
          userId,
          period: "DAILY",
          periodStart: date,
          productId: existing.demand.productId,
          productName: existing.demand.productName,
          quantity: existing.quantity,
          unit: existing.demand.unit,
          amountSpent: amountOf(existing.quantity, new Prisma.Decimal(unitPrice!)),
        },
      });
      consumptionRecordId = record.id;
      await this.prices.syncFromConsumption(tx, userId, priceKeys(record.productId, [date]));
    } else if (wasSupplied) {
      await this.stockLots.removeForSupply(tx, existing.id);
    }
    if (!toSupplied && wasSupplied && existing.consumptionRecordId) {
      const record = await tx.consumptionRecord.delete({ where: { id: existing.consumptionRecordId } });
      consumptionRecordId = null;
      if (record) await this.prices.syncFromConsumption(tx, userId, priceKeys(record.productId, [record.periodStart]));
    }
    const row = await tx.supply.update({
      where: { id: existing.id },
      data: { status: dto.status, date, unitPrice, consumptionRecordId },
      include: SUPPLY_INCLUDE,
    });
    if (toSupplied) await this.stockLots.createForSupply(tx, { ...existing, quantity: row.quantity }, date);
    await this.syncTradeRequest(tx, existing.id, dto.status);
    await this.feed.syncDemand(tx, existing.demandId);
    await this.offers.syncForDemand(tx, existing.demandId);
    return row;
  }

  private async oneSupply(id: string): Promise<SupplyDto> {
    return toSupplyDto(await this.prisma.supply.findUniqueOrThrow({ where: { id }, include: SUPPLY_INCLUDE }));
  }

  /** Deleting a SUPPLIED supply also deletes the consumption record it created (and re-derives that day's price). */
  async removeSupply(user: User, id: string): Promise<void> {
    const existing = await this.prisma.supply.findFirst({
      where: { id, userId: user.id },
      select: { consumptionRecordId: true, demandId: true, status: true },
    });
    if (!existing) throw new NotFoundException("Supply not found.");
    await this.prisma.$transaction(async (tx) => {
      await this.stockLots.assertUntouched(tx, id); // The lot itself goes with the supply (cascade).
      if (existing.status === "PENDING" || existing.status === "AGREED") await tellSupplier(tx, id, "SUPPLY_CANCELLED", user);
      // Its Manual buying request goes with it; requests accepted from a trader stay.
      await tx.tradeRequest.deleteMany({ where: { supplyId: id, fromSupply: true } });
      await tx.supply.delete({ where: { id } });
      if (existing.consumptionRecordId) {
        const record = await tx.consumptionRecord.delete({ where: { id: existing.consumptionRecordId } });
        if (record) await this.prices.syncFromConsumption(tx, user.id, priceKeys(record.productId, [record.periodStart]));
      }
      await this.feed.syncDemand(tx, existing.demandId);
      await this.offers.syncForDemand(tx, existing.demandId);
    });
  }
}

/** Money spent on a supply: quantity × unit price, to 2 decimals. */
const amountOf = (quantity: Prisma.Decimal, unitPrice: Prisma.Decimal) => quantity.mul(unitPrice).toDecimalPlaces(2);

/** Price-log keys for a product on some days (none when the product was deleted). */
const priceKeys = (productId: string | null, days: Date[]): PriceKey[] =>
  productId ? [...new Set(days.map(toIso))].map((date) => ({ productId, date })) : [];
