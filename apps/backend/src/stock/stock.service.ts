import { LOT_COST_SELECT, lotUnitCost } from "./lot-cost.js";
import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, type User } from "../generated/prisma/client.js";
import { toDate, toIso } from "../consumption/consumption.rollup.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { normalizeVisibleTo } from "../common/visible-to.js";
import { DEMAND_INCLUDE, fromMilli, milli, toDemandDto } from "../supply-demand/demand.mapper.js";
import type {
  CreateStockLotDto,
  SellStockDto,
  StockMarketPostDto,
  WasteRecordDto,
  WasteStockDto,
  AllocateStockDto,
  CancelStockAllocationDto,
  AllocationPlanDto,
  DiscardStockDto,
  IncomingSupplyDto,
  InspectStockLotDto,
  ListStockLotsQueryDto,
  StockAllocationDto,
  StockFinanceDto,
  StockFinanceLotDto,
  StockFinanceProductDto,
  StockInsightDto,
  StockLotDto,
  StockMoneySplitDto,
  StockLotStateName,
} from "./dto/stock.dto.js";
import { planAllocation } from "./stock-allocation.js";
import { newCode, StockLotsService } from "./stock-lots.service.js";
import { ACCEPTED_INCLUDE, stillTaken } from "../offers/offer-sync.service.js";
import { ORDER_TERMS_INCLUDE, orderTerms } from "../common/order-terms.js";

/** A lot with the releases that still count (cancelled ones gave their quantity back). */
export const LOT_INCLUDE = {
  releases: { where: { cancelledAt: null }, orderBy: { releasedAt: "desc" } },
  offers: { select: { available: true } },
} as const satisfies Prisma.StockLotInclude;
export type LotRow = Prisma.StockLotGetPayload<{ include: typeof LOT_INCLUDE }>;

/** A lot with what it cost and every way its quantity left: releases, and market offers with their accepted deals. */
const FINANCE_LOT_INCLUDE = {
  // What was paid for it: the supply, purchase (market or off-market) or order piece it came from.
  ...LOT_COST_SELECT,
  releases: { where: { cancelledAt: null }, select: { kind: true, quantity: true } },
  offers: {
    select: {
      available: true,
      availableUntil: true,
      taken: true,
      requests: { where: { status: "ACCEPTED" }, include: ACCEPTED_INCLUDE },
    },
  },
} as const satisfies Prisma.StockLotInclude;

const emptySplit = (): StockMoneySplitDto => ({
  received: 0, paid: 0, inStock: 0, inStockValue: 0, used: 0, usedCost: 0, onMarket: 0, onMarketCost: 0,
  sold: 0, soldCost: 0, revenue: 0, marketProfit: 0, wasted: 0, wasteCost: 0,
});
const SPLIT_KEYS = Object.keys(emptySplit()) as (keyof StockMoneySplitDto)[];
/** Quantities to 3 decimals, money to cents. */
const roundSplit = <T extends StockMoneySplitDto>(s: T): T => {
  const out = { ...s };
  for (const k of SPLIT_KEYS) out[k] = ["received", "inStock", "used", "onMarket", "sold", "wasted"].includes(k) ? round3(s[k]) : money(s[k]);
  return out;
};

const ALLOCATION_INCLUDE = {
  releases: { orderBy: { position: "asc" }, include: { lot: { select: { code: true, supplierName: true, stockedAt: true } } } },
} as const satisfies Prisma.StockAllocationInclude;
type AllocationRow = Prisma.StockAllocationGetPayload<{ include: typeof ALLOCATION_INCLUDE }>;

const toAllocationDto = (a: AllocationRow): StockAllocationDto => ({
  id: a.id,
  code: a.code,
  productId: a.productId,
  product: a.productName,
  category: a.categoryName,
  unit: a.unit,
  requested: a.requested.toNumber(),
  covered: a.covered.toNumber(),
  shortfall: a.shortfall.toNumber(),
  reason: a.reason,
  neededOn: toIso(a.neededOn),
  cancelledAt: a.cancelledAt?.toISOString() ?? null,
  cancelReason: a.cancelReason,
  releasedAt: a.createdAt.toISOString(),
  lines: a.releases.map((r) => ({
    releaseId: r.id,
    lotId: r.lotId,
    lotCode: r.lotCode ?? r.lot?.code ?? "",
    supplierName: r.supplierName ?? r.lot?.supplierName ?? "",
    stockedAt: toIso(r.stockedAt ?? r.lot!.stockedAt),
    quality: r.quality,
    bestBefore: r.bestBefore ? toIso(r.bestBefore) : null,
    take: r.quantity.toNumber(),
    remainingAfter: r.remainingAfter?.toNumber() ?? null,
  })),
});

const MARKET_INCLUDE = {
  stockLot: { select: { code: true } },
  _count: { select: { requests: { where: { status: "PENDING" } } } },
} as const satisfies Prisma.ProduceOfferInclude;
type MarketRow = Prisma.ProduceOfferGetPayload<{ include: typeof MARKET_INCLUDE }>;

const toMarketDto = (o: MarketRow): StockMarketPostDto => ({
  offerId: o.id,
  lotId: o.stockLotId,
  lotCode: o.stockLot?.code ?? null,
  product: o.productName,
  category: o.category,
  unit: o.unit,
  quantity: o.quantity.toNumber(),
  taken: o.taken.toNumber(),
  available: o.available.toNumber(),
  unitPrice: o.unitPrice.toNumber(),
  availableFrom: toIso(o.availableFrom),
  availableUntil: o.availableUntil ? toIso(o.availableUntil) : null,
  status: o.status,
  visibleTo: normalizeVisibleTo(o.visibleTo),
  pendingRequests: o._count.requests,
  createdAt: o.createdAt.toISOString(),
});

/** What a release keeps of its lot, so its plan still reads right if the lot is removed later. */
export const lotCopy = (l: { code: string; supplierName: string; stockedAt: Date }) => ({ lotCode: l.code, supplierName: l.supplierName, stockedAt: l.stockedAt });

const DAY_MS = 86_400_000;
/** Lots this many days (or fewer) from best-before are flagged EXPIRING. */
export const EXPIRING_DAYS = 2;

export const today = () => toIso(new Date());
const daysBetween = (fromIso: string, toIsoDay: string) => Math.round((toDate(toIsoDay).getTime() - toDate(fromIso).getTime()) / DAY_MS);
const num = (d: Prisma.Decimal) => d.toNumber();
const round1 = (n: number) => Math.round(n * 10) / 10;
/** Float sums of 3-decimal quantities, back to 3 decimals. */
const round3 = (n: number) => Math.round(n * 1000) / 1000;
/** LKR to 2 decimals. */
const money = (n: number) => Math.round(n * 100) / 100;

function lotState(lot: { remaining: Prisma.Decimal; bestBefore: Date | null; sellFrom?: Date | null }, day: string): StockLotStateName {
  if (lot.remaining.lte(0)) return "DEPLETED";
  if (!lot.bestBefore) return "AWAITING_INSPECTION";
  const left = daysBetween(day, toIso(lot.bestBefore));
  if (left < 0) return "EXPIRED";
  if (lot.sellFrom && toIso(lot.sellFrom) <= day) return "EXTRA";
  return left <= EXPIRING_DAYS ? "EXPIRING" : "FRESH";
}

export function toLotDto(l: LotRow, day = today()): StockLotDto {
  return {
    id: l.id,
    code: l.code,
    supplyId: l.supplyId,
    offerRequestId: l.offerRequestId,
    pieceId: l.pieceId,
    manual: l.manual,
    productId: l.productId,
    product: l.productName,
    category: l.categoryName,
    unit: l.unit,
    supplierName: l.supplierName,
    quantity: num(l.quantity),
    remaining: num(l.remaining),
    stockedAt: toIso(l.stockedAt),
    quality: l.quality,
    bestBefore: l.bestBefore ? toIso(l.bestBefore) : null,
    sellFrom: l.sellFrom ? toIso(l.sellFrom) : null,
    onMarket: num(l.offers.reduce((s, o) => s.add(o.available), new Prisma.Decimal(0))),
    daysLeft: l.bestBefore ? daysBetween(day, toIso(l.bestBefore)) : null,
    state: lotState(l, day),
    inspectedBy: l.inspectedBy,
    inspectedAt: l.inspectedAt?.toISOString() ?? null,
    storageLocation: l.storageLocation,
    temperatureC: l.temperatureC ? num(l.temperatureC) : null,
    moisturePct: l.moisturePct ? num(l.moisturePct) : null,
    notes: l.notes,
    releases: l.releases.map((r) => ({
      id: r.id,
      kind: r.kind,
      quantity: num(r.quantity),
      reason: r.reason,
      releasedAt: r.releasedAt.toISOString(),
    })),
    createdAt: l.createdAt.toISOString(),
  };
}

/** A buyer's stock: lots from delivered supplies, their inspection records, allocation and history. */
@Injectable()
export class StockService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stockLots: StockLotsService,
  ) {}

  async listLots(user: User, query: ListStockLotsQueryDto): Promise<StockLotDto[]> {
    const history = query.view === "HISTORY";
    const rows = await this.prisma.stockLot.findMany({
      where: { userId: user.id, remaining: history ? { lte: 0 } : { gt: 0 } },
      include: LOT_INCLUDE,
      orderBy: history ? [{ updatedAt: "desc" }] : [{ bestBefore: { sort: "asc", nulls: "first" } }, { stockedAt: "asc" }],
    });
    const day = today();
    return rows.map((r) => toLotDto(r, day));
  }

  async findByCode(user: User, code: string): Promise<StockLotDto> {
    const lot = await this.prisma.stockLot.findFirst({
      where: { userId: user.id, code: { equals: code.trim(), mode: "insensitive" } },
      include: LOT_INCLUDE,
    });
    if (!lot) throw new NotFoundException("No stock lot with that code.");
    return toLotDto(lot);
  }

  /**
   * Stock a buyer adds by hand: a new lot, then the same steps as any lot. IN_STOCK is checked now when a quality check
   * is given; EXTRA is checked and extra from the day it's stocked; WASTE is moved straight to waste. If a step fails
   * its usual checks, the new lot is removed again.
   */
  async createManual(user: User, dto: CreateStockLotDto): Promise<StockLotDto> {
    const day = today();
    const stockedAt = dto.stockedAt ?? day;
    if (toIso(toDate(stockedAt)) !== stockedAt) throw new BadRequestException("Choose a valid day it came into stock.");
    if (stockedAt > day) throw new BadRequestException("The day it came into stock can't be in the future. Stock on its way is a supply on one of your demands.");
    if (dto.bucket === "EXTRA" && !dto.inspection) throw new BadRequestException("Record the quality check (quality and best-before) to add it as extra.");
    const product = await this.prisma.product.findFirst({ where: { id: dto.productId, userId: user.id }, select: { id: true, name: true, unit: true } });
    if (!product) throw new BadRequestException("Choose one of your products.");

    const lot = await this.prisma.$transaction((tx) =>
      this.stockLots.createLot(tx, {
        userId: user.id,
        source: { manual: true },
        productId: product.id,
        productName: product.name,
        unit: product.unit,
        supplierName: dto.supplierName || "Added by hand",
        quantity: dto.quantity,
        stockedAt: toDate(stockedAt),
        notes: dto.notes || null,
      }),
    );
    try {
      if (dto.bucket === "EXTRA") return await this.inspect(user, lot.id, { ...dto.inspection!, sellFrom: stockedAt });
      if (dto.inspection) {
        const checked = await this.inspect(user, lot.id, dto.inspection);
        if (dto.bucket === "IN_STOCK") return checked;
      }
      if (dto.bucket === "WASTE") return await this.waste(user, lot.id, { reason: dto.wasteReason });
      return toLotDto(await this.prisma.stockLot.findUniqueOrThrow({ where: { id: lot.id }, include: LOT_INCLUDE }), day);
    } catch (e) {
      await this.prisma.stockLot.delete({ where: { id: lot.id } }).catch(() => undefined);
      throw e;
    }
  }

  async inspect(user: User, id: string, dto: InspectStockLotDto): Promise<StockLotDto> {
    const lot = await this.prisma.stockLot.findFirst({ where: { id, userId: user.id } });
    if (!lot) throw new NotFoundException("Stock lot not found.");
    if (toIso(toDate(dto.bestBefore)) !== dto.bestBefore) throw new BadRequestException("Choose a valid best-before date.");
    if (dto.bestBefore < toIso(lot.stockedAt)) throw new BadRequestException("Best-before can't be before the day it was stocked.");
    if (dto.sellFrom) {
      if (toIso(toDate(dto.sellFrom)) !== dto.sellFrom) throw new BadRequestException("Choose a valid extra-from day.");
      if (dto.sellFrom < toIso(lot.stockedAt) || dto.sellFrom > dto.bestBefore) {
        throw new BadRequestException("The extra-from day must be between the day it was stocked and best-before.");
      }
    }
    const updated = await this.prisma.stockLot.update({
      where: { id },
      data: {
        quality: dto.quality,
        bestBefore: toDate(dto.bestBefore),
        ...(dto.sellFrom !== undefined ? { sellFrom: dto.sellFrom ? toDate(dto.sellFrom) : null } : {}),
        inspectedAt: new Date(),
        ...(dto.inspectedBy !== undefined ? { inspectedBy: dto.inspectedBy || null } : {}),
        ...(dto.storageLocation !== undefined ? { storageLocation: dto.storageLocation || null } : {}),
        ...(dto.temperatureC !== undefined ? { temperatureC: dto.temperatureC } : {}),
        ...(dto.moisturePct !== undefined ? { moisturePct: dto.moisturePct } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes || null } : {}),
      },
      include: LOT_INCLUDE,
    });
    // Posts made from the lot before its check (a crop's posts move into its lot at harvest) are on sale until
    // best-before at the latest, like any post from stock (D13/D17).
    const bestBefore = toDate(dto.bestBefore);
    await this.prisma.produceOffer.updateMany({
      where: { stockLotId: id, status: { not: "CLOSED" }, OR: [{ availableUntil: null }, { availableUntil: { gt: bestBefore } }] },
      data: { availableUntil: bestBefore },
    });
    return toLotDto(updated);
  }

  /**
   * Posts stock from a lot to the market: the quantity is set aside from the lot (a MARKET release) and an open offer
   * goes up, on sale from today until the lot's best-before. Take back what doesn't sell with takeBack().
   */
  async sell(user: User, id: string, dto: SellStockDto): Promise<StockLotDto> {
    const day = today();
    return this.prisma.$transaction(async (tx) => {
      const lot = await tx.stockLot.findFirst({ where: { id, userId: user.id } });
      if (!lot) throw new NotFoundException("Stock lot not found.");
      if (!lot.bestBefore) throw new BadRequestException("Record this lot's quality check (best-before) before selling it.");
      if (toIso(lot.bestBefore) < day) throw new BadRequestException("This lot is past best-before, so it can't go on the market. Move it to waste.");
      const quantity = new Prisma.Decimal(dto.quantity);
      if (quantity.gt(lot.remaining)) throw new BadRequestException(`Only ${num(lot.remaining)} ${lot.unit} is left in this lot.`);
      const visibleTo = normalizeVisibleTo(dto.visibleTo);
      if (!visibleTo.length) throw new BadRequestException("Choose who can see it on the market.");
      const { count } = await tx.stockLot.updateMany({ where: { id, remaining: { gte: quantity } }, data: { remaining: { decrement: quantity } } });
      if (count === 0) throw new ConflictException("This lot changed meanwhile. Reload and try again.");
      const offer = await tx.produceOffer.create({
        data: {
          userId: user.id,
          productName: lot.productName,
          category: lot.categoryName,
          unit: lot.unit,
          quantity,
          unitPrice: dto.unitPrice,
          availableFrom: toDate(day),
          availableUntil: lot.bestBefore,
          location: lot.storageLocation,
          notes: dto.notes || null,
          available: quantity,
          status: "OPEN",
          visibleTo,
          stockLotId: lot.id,
        },
      });
      await tx.stockRelease.create({
        data: {
          lotId: lot.id,
          ...lotCopy(lot),
          kind: "MARKET",
          quantity,
          remainingAfter: lot.remaining.sub(quantity),
          quality: lot.quality,
          bestBefore: lot.bestBefore,
          reason: "Posted to the market",
          offerId: offer.id,
        },
      });
      return toLotDto(await tx.stockLot.findUniqueOrThrow({ where: { id }, include: LOT_INCLUDE }), day);
    });
  }

  /**
   * Takes back what hasn't sold of a market post made from stock: it goes back into the lot. Nothing sold: the post is
   * deleted. Something sold: the post closes at what was sold.
   */
  async takeBack(user: User, offerId: string): Promise<StockMarketPostDto | null> {
    return this.prisma.$transaction(async (tx) => {
      const offer = await tx.produceOffer.findFirst({ where: { id: offerId, userId: user.id, stockLotId: { not: null } } });
      if (!offer) throw new NotFoundException("Market post from stock not found.");
      if (offer.available.lte(0)) throw new BadRequestException("Nothing is left to take back; it has all sold.");
      // Nothing is left to request, so pending requests on it are cancelled (as when the poster closes an offer).
      await tx.offerRequest.updateMany({ where: { offerId: offer.id, status: "PENDING" }, data: { status: "CANCELLED", decidedAt: new Date() } });
      await this.stockLots.returnFromOffer(tx, offer.id);
      const row = await tx.produceOffer.findUnique({ where: { id: offer.id }, include: MARKET_INCLUDE });
      return row ? toMarketDto(row) : null;
    });
  }

  /**
   * Moves everything left in a lot to waste (e.g. past best-before, or spoiled). Stock set aside for the lot's market
   * posts but not sold yet is the same spoiled batch, so it comes off the market (pending requests cancelled) and is
   * wasted too; what was already sold stays sold, for the poster to settle with those buyers.
   */
  async waste(user: User, id: string, dto: WasteStockDto): Promise<StockLotDto> {
    return this.prisma.$transaction(async (tx) => {
      const owned = await tx.stockLot.findFirst({ where: { id, userId: user.id }, select: { id: true } });
      if (!owned) throw new NotFoundException("Stock lot not found.");
      const posts = await tx.produceOffer.findMany({ where: { stockLotId: id, available: { gt: 0 } }, select: { id: true } });
      for (const o of posts) {
        await tx.offerRequest.updateMany({ where: { offerId: o.id, status: "PENDING" }, data: { status: "CANCELLED", decidedAt: new Date() } });
        await this.stockLots.returnFromOffer(tx, o.id);
      }
      const lot = await tx.stockLot.findFirstOrThrow({ where: { id } });
      if (lot.remaining.lte(0)) throw new BadRequestException("Nothing is left in this lot.");
      const { count } = await tx.stockLot.updateMany({ where: { id, remaining: lot.remaining }, data: { remaining: 0 } });
      if (count === 0) throw new ConflictException("This lot changed meanwhile. Reload and try again.");
      await tx.stockRelease.create({
        data: {
          lotId: id,
          ...lotCopy(lot),
          kind: "DISCARDED",
          quantity: lot.remaining,
          remainingAfter: 0,
          quality: lot.quality,
          bestBefore: lot.bestBefore,
          reason: dto.reason || "Past best-before",
        },
      });
      return toLotDto(await tx.stockLot.findUniqueOrThrow({ where: { id }, include: LOT_INCLUDE }));
    });
  }

  /** Every waste record (discarded stock that wasn't undone), newest first. */
  async listWaste(user: User): Promise<WasteRecordDto[]> {
    const rows = await this.prisma.stockRelease.findMany({
      where: { kind: "DISCARDED", cancelledAt: null, lot: { userId: user.id } },
      include: { lot: { select: { code: true, productName: true, categoryName: true, unit: true, supplierName: true, stockedAt: true, quality: true, bestBefore: true } } },
      orderBy: { releasedAt: "desc" },
    });
    return rows.map((r) => ({
      id: r.id,
      wastedAt: r.releasedAt.toISOString(),
      quantity: num(r.quantity),
      reason: r.reason,
      lotId: r.lotId,
      lotCode: r.lotCode ?? r.lot?.code ?? "",
      product: r.lot?.productName ?? "",
      category: r.lot?.categoryName ?? null,
      unit: r.lot?.unit ?? "",
      supplierName: r.supplierName ?? r.lot?.supplierName ?? "",
      stockedAt: r.stockedAt ? toIso(r.stockedAt) : r.lot ? toIso(r.lot.stockedAt) : null,
      quality: r.quality ?? r.lot?.quality ?? null,
      bestBefore: r.bestBefore ? toIso(r.bestBefore) : r.lot?.bestBefore ? toIso(r.lot.bestBefore) : null,
    }));
  }

  async discard(user: User, id: string, dto: DiscardStockDto): Promise<StockLotDto> {
    const lot = await this.prisma.stockLot.findFirst({ where: { id, userId: user.id } });
    if (!lot) throw new NotFoundException("Stock lot not found.");
    const quantity = new Prisma.Decimal(dto.quantity);
    if (quantity.gt(lot.remaining)) throw new BadRequestException(`Only ${num(lot.remaining)} ${lot.unit} is left in this lot.`);
    const updated = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.stockLot.updateMany({
        where: { id, remaining: { gte: quantity } },
        data: { remaining: { decrement: quantity } },
      });
      if (count === 0) throw new ConflictException("This lot changed meanwhile. Reload and try again.");
      await tx.stockRelease.create({
        data: { lotId: id, ...lotCopy(lot), kind: "DISCARDED", quantity, remainingAfter: lot.remaining.sub(quantity), reason: dto.reason },
      });
      return tx.stockLot.findUniqueOrThrow({ where: { id }, include: LOT_INCLUDE });
    });
    return toLotDto(updated);
  }

  /** The buyer's lots of the product being allocated: by product id (and same-named lots without one) or by name. */
  private async lotsFor(tx: Prisma.TransactionClient, user: User, dto: AllocateStockDto) {
    let name = dto.product ?? "";
    let unit: string | null = null;
    if (dto.productId) {
      const product = await tx.product.findFirst({ where: { id: dto.productId, userId: user.id }, select: { name: true, unit: true } });
      if (!product) throw new NotFoundException("Product not found.");
      name = product.name;
      unit = product.unit;
    }
    const sameName = { productName: { equals: name, mode: "insensitive" as const } };
    const lots = await tx.stockLot.findMany({
      where: {
        userId: user.id,
        remaining: { gt: 0 },
        OR: dto.productId ? [{ productId: dto.productId }, { productId: null, ...sameName }] : [sameName],
      },
      include: LOT_INCLUDE,
    });
    // Quantities only add up within one unit: the product's own, else the most recent lot's.
    unit ??= lots.reduce<LotRow | null>((a, l) => (!a || l.stockedAt > a.stockedAt ? l : a), null)?.unit ?? null;
    return { name, unit, lots: lots.filter((l) => l.unit === unit), match: { sameName, productId: dto.productId } };
  }

  /** The day a need is for: today by default; a later day plans ahead. */
  private neededDay(date: string | undefined): string {
    const now = today();
    if (date === undefined) return now;
    if (toIso(toDate(date)) !== date) throw new BadRequestException("Choose a valid day it's needed.");
    // A day behind UTC's today is allowed, so a viewer ahead of UTC can still pick their own today.
    if (date < toIso(new Date(toDate(now).getTime() - DAY_MS))) throw new BadRequestException("Choose today or a later day.");
    return date;
  }

  private async plan(tx: Prisma.TransactionClient, user: User, dto: AllocateStockDto, released: boolean) {
    const day = this.neededDay(dto.date);
    const { name, unit, lots, match } = await this.lotsFor(tx, user, dto);
    const sameProduct = match.productId ? [{ productId: match.productId }, { productId: null, ...match.sameName }] : [match.sameName];
    const [coming, demandRows] = unit
      ? await Promise.all([
          tx.supply.findMany({
            where: { userId: user.id, status: { in: ["PENDING", "AGREED"] }, date: { lte: toDate(day) }, demand: { unit, OR: sameProduct } },
            select: { id: true, demandId: true, supplierName: true, date: true, quantity: true, status: true },
            orderBy: [{ date: "asc" }, { createdAt: "asc" }],
          }),
          tx.demand.findMany({
            where: { userId: user.id, unit, OR: sameProduct, periodStart: { lte: toDate(day) } },
            include: { ...DEMAND_INCLUDE, feedPost: { select: { status: true, visibleTo: true } } },
            orderBy: { periodStart: "asc" },
          }),
        ])
      : [[], []];
    const now = today();
    const demands = demandRows
      .map((row) => ({ d: toDemandDto(row), post: row.feedPost }))
      .filter(({ d }) => d.periodEnd >= now && milli(d.committed) < milli(d.quantity))
      .map(({ d, post }) => ({
        id: d.id,
        period: d.period,
        periodStart: d.periodStart,
        periodEnd: d.periodEnd,
        quantity: d.quantity,
        supplied: d.supplied,
        agreed: d.agreed,
        pending: d.pending,
        open: fromMilli(milli(d.quantity) - milli(d.committed)),
        notes: d.notes,
        post: post ? { status: post.status, visibleTo: normalizeVisibleTo(post.visibleTo) } : null,
      }));
    const ofStatus = (status: "PENDING" | "AGREED") => coming.filter((s) => s.status === status);
    const milliSum = (xs: { quantity: Prisma.Decimal | number }[]) => xs.reduce((n, x) => n + milli(Number(x.quantity)), 0);
    const requested = new Prisma.Decimal(dto.quantity);
    const plan = planAllocation(lots, requested, day);
    // How much of the shortfall is already handled: supplies on their way, then demands still waiting for supply.
    const expected = milliSum(coming);
    const askedFor = demands.reduce((n, d) => n + milli(d.open), 0);
    const uncovered = Math.max(0, milli(num(plan.shortfall)) - expected - askedFor);
    const sum = (ls: LotRow[]) => num(ls.reduce((s, l) => s.add(l.remaining), new Prisma.Decimal(0)));
    const result: AllocationPlanDto = {
      product: name,
      unit,
      neededOn: day,
      requested: num(requested),
      covered: num(plan.covered),
      shortfall: num(plan.shortfall),
      available: num(plan.available),
      incoming: {
        agreedSupplies: ofStatus("AGREED").length,
        agreedQuantity: fromMilli(milliSum(ofStatus("AGREED"))),
        pendingSupplies: ofStatus("PENDING").length,
        pendingQuantity: fromMilli(milliSum(ofStatus("PENDING"))),
        supplies: coming.map((s) => ({
          id: s.id,
          demandId: s.demandId,
          supplierName: s.supplierName,
          date: toIso(s.date),
          quantity: num(s.quantity),
          status: s.status as "PENDING" | "AGREED",
        })),
      },
      demands,
      shortage: { expected: fromMilli(expected), askedFor: fromMilli(askedFor), uncovered: fromMilli(uncovered) },
      lines: plan.lines.map(({ lot, take }) => ({
        lot: toLotDto(lot, day),
        take: num(take),
        remainingAfter: num(lot.remaining.sub(take)),
      })),
      skipped: {
        expiredLots: plan.expired.length,
        expiredQuantity: sum(plan.expired),
        awaitingInspectionLots: plan.awaitingInspection.length,
        awaitingInspectionQuantity: sum(plan.awaitingInspection),
      },
      released,
      allocationId: null,
      code: null,
    };
    return { plan, dto: result };
  }

  /** Which lots would cover the need, without changing anything. */
  async preview(user: User, dto: AllocateStockDto): Promise<AllocationPlanDto> {
    return (await this.plan(this.prisma, user, dto, false)).dto;
  }

  /** Releases the planned quantities from their lots (recomputed and re-checked inside the transaction). */
  async allocate(user: User, dto: AllocateStockDto): Promise<AllocationPlanDto> {
    return this.prisma.$transaction(async (tx) => {
      const { plan, dto: result } = await this.plan(tx, user, dto, true);
      if (plan.lines.length === 0) throw new BadRequestException("There's no usable stock of this product to release.");
      if (plan.shortfall.gt(0) && !dto.allowPartial) {
        const u = result.unit ?? "";
        throw new ConflictException(
          `Current stock covers only ${result.covered} ${u} of the ${result.requested} ${u} needed. Confirm releasing just ${result.covered} ${u}, or wait until the shortage is covered.`,
        );
      }
      const first = plan.lines[0].lot;
      const now = new Date();
      let code = newCode("REL", now);
      for (let i = 0; i < 5 && (await tx.stockAllocation.findUnique({ where: { code }, select: { id: true } })); i++) code = newCode("REL", now);
      const allocation = await tx.stockAllocation.create({
        data: {
          code,
          userId: user.id,
          productId: dto.productId ?? first.productId,
          productName: result.product || first.productName,
          categoryName: first.categoryName,
          unit: result.unit ?? first.unit,
          neededOn: toDate(result.neededOn),
          requested: dto.quantity,
          covered: plan.covered,
          shortfall: plan.shortfall,
          reason: dto.reason || null,
        },
      });
      for (const [i, { lot, take }] of plan.lines.entries()) {
        const { count } = await tx.stockLot.updateMany({
          where: { id: lot.id, remaining: { gte: take } },
          data: { remaining: { decrement: take } },
        });
        if (count === 0) throw new ConflictException("Stock changed meanwhile. Check stock again.");
        await tx.stockRelease.create({
          data: {
            lotId: lot.id,
            ...lotCopy(lot),
            allocationId: allocation.id,
            position: i + 1,
            kind: "USED",
            quantity: take,
            remainingAfter: lot.remaining.sub(take),
            quality: lot.quality,
            bestBefore: lot.bestBefore,
            reason: dto.reason || null,
          },
        });
      }
      return { ...result, allocationId: allocation.id, code: allocation.code };
    });
  }

  /** Every release from stock with its release plan, newest first. */
  async listAllocations(user: User): Promise<StockAllocationDto[]> {
    const rows = await this.prisma.stockAllocation.findMany({
      where: { userId: user.id, orderId: null },
      include: ALLOCATION_INCLUDE,
      orderBy: { createdAt: "desc" },
    });
    return rows.map(toAllocationDto);
  }

  /**
   * Cancels a release (e.g. one made by mistake): every lot gets its quantity back, and the release and its lot
   * releases are kept, marked cancelled, so the Released tab still shows what happened.
   */
  async cancelAllocation(user: User, id: string, dto: CancelStockAllocationDto): Promise<StockAllocationDto> {
    return this.prisma.$transaction(async (tx) => {
      const allocation = await tx.stockAllocation.findFirst({ where: { id, userId: user.id, orderId: null }, select: { id: true } });
      if (!allocation) throw new NotFoundException("Release not found.");
      if (!(await this.stockLots.cancelAllocation(tx, id, dto.reason || null))) {
        throw new ConflictException("This release was already cancelled.");
      }
      return toAllocationDto(await tx.stockAllocation.findUniqueOrThrow({ where: { id }, include: ALLOCATION_INCLUDE }));
    });
  }

  /** Accepted supplies still on their way: PENDING (may come) and AGREED (confirmed to come soon). */
  async incoming(user: User): Promise<IncomingSupplyDto[]> {
    const rows = await this.prisma.supply.findMany({
      where: { userId: user.id, status: { in: ["PENDING", "AGREED"] } },
      include: { demand: { select: { productId: true, productName: true, unit: true, product: { select: { category: { select: { name: true } } } } } } },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    });
    return rows.map((s) => ({
      id: s.id,
      demandId: s.demandId,
      productId: s.demand.productId,
      product: s.demand.productName,
      category: s.demand.product?.category?.name ?? null,
      unit: s.demand.unit,
      supplierName: s.supplierName,
      date: toIso(s.date),
      quantity: num(s.quantity),
      unitPrice: s.unitPrice ? num(s.unitPrice) : null,
      status: s.status as "PENDING" | "AGREED",
      notes: s.notes,
    }));
  }

  /**
   * Everything on its way into the user's stock, for insights and finance. Buyers (and sellers' stock demands): supplies
   * PENDING or AGREED. Sellers and suppliers also: accepted purchases for stock not received yet (market and off-market, AGREED) and
   * order pieces not received yet (PENDING, or AGREED once confirmed). Suppliers also: their crops not harvested yet.
   */
  private async incomingFor(user: User): Promise<IncomingSupplyDto[]> {
    const supplies = await this.incoming(user);
    if (user.role !== "SELLER" && user.role !== "SUPPLIER") return supplies;
    const [purchases, trades, pieces] = await Promise.all([
      this.prisma.offerRequest.findMany({
        where: { requesterId: user.id, forStock: true, status: "ACCEPTED", receivedAt: null, stockOfferId: null },
        include: { poster: { select: { firstName: true, lastName: true } } },
      }),
      this.prisma.tradeRequest.findMany({
        where: { sellerId: user.id, direction: "BUY", forStock: true, status: "ACCEPTED", receivedAt: null },
        include: { trader: { select: { name: true } } },
      }),
      this.prisma.orderPiece.findMany({
        where: { status: { in: ["PENDING", "CONFIRMED"] }, order: { sellerId: user.id, status: { in: ["IN_PROGRESS", "READY"] } } },
        include: { order: { include: ORDER_TERMS_INCLUDE } },
      }),
    ]);
    // Suppliers' own crops not harvested yet (sellers have none).
    const plans = await this.prisma.producePlan.findMany({
      where: { userId: user.id, status: { in: ["PLANNED", "PLANTED", "GROWING"] } },
      include: { user: { select: { firstName: true, lastName: true } } },
    });
    const row = (v: Omit<IncomingSupplyDto, "productId" | "category" | "demandId">): IncomingSupplyDto => ({ ...v, productId: null, category: null, demandId: null });
    return [
      ...supplies,
      ...purchases.map((r) =>
        row({ id: r.id, product: r.productName, unit: r.unit, supplierName: `${r.poster.firstName} ${r.poster.lastName}`.trim(), date: toIso(r.date), quantity: num(r.quantity), unitPrice: num(r.unitPrice), status: "AGREED", notes: r.notes }),
      ),
      ...trades.map((t) =>
        row({ id: t.id, product: t.productName, unit: t.unit, supplierName: t.trader.name, date: toIso(t.date), quantity: num(t.quantity), unitPrice: t.unitPrice ? num(t.unitPrice) : null, status: "AGREED", notes: t.notes }),
      ),
      ...pieces.map((p) => {
        const terms = orderTerms(p.order);
        return row({
          id: p.id,
          product: terms.productName,
          unit: terms.unit,
          supplierName: p.supplierName,
          date: toIso(p.date),
          quantity: num(p.quantity),
          unitPrice: p.unitPrice ? num(p.unitPrice) : null,
          status: p.status === "CONFIRMED" ? "AGREED" : "PENDING",
          notes: p.notes,
        });
      }),
      ...plans.map((p) => ({
        ...row({
          id: p.id,
          product: p.productName,
          unit: p.unit,
          supplierName: `${p.user.firstName} ${p.user.lastName}`.trim(),
          date: toIso(p.harvestFrom),
          quantity: num(p.expectedQuantity),
          unitPrice: null,
          status: p.status === "PLANNED" ? ("PENDING" as const) : ("AGREED" as const),
          notes: p.statusNote ?? p.notes,
        }),
        productId: p.productId,
        category: p.categoryName,
      })),
    ].sort((a, b) => a.date.localeCompare(b.date));
  }

  /** How each product's stock behaved: shelf life, how fast lots run out, waste, and what's still coming. */
  async insights(user: User): Promise<StockInsightDto[]> {
    const day = today();
    const [lots, incoming] = await Promise.all([
      this.prisma.stockLot.findMany({ where: { userId: user.id }, include: LOT_INCLUDE }),
      this.incomingFor(user),
    ]);
    const keyOf = (productId: string | null, name: string, unit: string) => `${productId ?? name.toLowerCase()}|${unit}`;
    const groups = new Map<string, StockInsightDto & { shelf: number[]; deplete: number[] }>();
    const group = (productId: string | null, product: string, category: string | null, unit: string) => {
      const key = keyOf(productId, product, unit);
      let g = groups.get(key);
      if (!g) {
        g = {
          productId, product, category, unit, lots: 0, received: 0, inStock: 0, used: 0, discarded: 0, expired: 0,
          wastePct: 0, avgShelfLifeDays: null, avgDaysToDeplete: null, incomingPending: 0, incomingAgreed: 0,
          lastStockedAt: null, shelf: [], deplete: [],
        };
        groups.set(key, g);
      }
      return g;
    };

    for (const l of lots) {
      const g = group(l.productId, l.productName, l.categoryName, l.unit);
      const stocked = toIso(l.stockedAt);
      g.lots++;
      g.received += num(l.quantity);
      if (!g.lastStockedAt || stocked > g.lastStockedAt) g.lastStockedAt = stocked;
      for (const r of l.releases) {
        if (r.kind === "USED") g.used += num(r.quantity);
        else if (r.kind === "DISCARDED") g.discarded += num(r.quantity);
      }
      const state = lotState(l, day);
      if (state === "EXPIRED") g.expired += num(l.remaining);
      else g.inStock += num(l.remaining);
      if (l.bestBefore) g.shelf.push(daysBetween(stocked, toIso(l.bestBefore)));
      if (state === "DEPLETED" && l.releases.length) g.deplete.push(daysBetween(stocked, toIso(l.releases[0].releasedAt)));
    }
    for (const s of incoming) {
      const g = group(s.productId, s.product, s.category, s.unit);
      if (s.status === "AGREED") g.incomingAgreed += s.quantity;
      else g.incomingPending += s.quantity;
    }

    const avg = (xs: number[]) => (xs.length ? round1(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
    return [...groups.values()]
      .map(({ shelf, deplete, ...g }) => ({
        ...g,
        received: round3(g.received),
        inStock: round3(g.inStock),
        used: round3(g.used),
        discarded: round3(g.discarded),
        expired: round3(g.expired),
        incomingPending: round3(g.incomingPending),
        incomingAgreed: round3(g.incomingAgreed),
        wastePct: g.received ? round1(((g.discarded + g.expired) / g.received) * 100) : 0,
        avgShelfLifeDays: avg(shelf),
        avgDaysToDeplete: avg(deplete),
      }))
      .sort((a, b) => a.product.localeCompare(b.product));
  }

  /**
   * How money moved through the stock: what was paid for each lot and where that went (still in stock, used for
   * orders, on the market, sold, wasted), what selling on the market earned, and what incoming supplies will cost.
   * There's no payment record, so money is quantity × the supply's unit price.
   */
  async finance(user: User): Promise<StockFinanceDto> {
    const day = today();
    const [rows, incoming] = await Promise.all([
      this.prisma.stockLot.findMany({ where: { userId: user.id }, include: FINANCE_LOT_INCLUDE, orderBy: [{ stockedAt: "desc" }, { createdAt: "desc" }] }),
      this.incomingFor(user),
    ]);

    const lots: StockFinanceLotDto[] = rows.map((l) => {
      const paidPer = lotUnitCost(l);
      // Unknown cost is reported (costKnown false, totals.unpricedLots) rather than silently valued at 0.
      const price = paidPer ? num(paidPer) : 0;
      const state = lotState(l, day);
      const s = emptySplit();
      s.received = num(l.quantity);
      const remaining = num(l.remaining);
      if (state === "EXPIRED") s.wasted += remaining;
      else s.inStock += remaining;
      for (const r of l.releases) {
        if (r.kind === "USED") s.used += num(r.quantity);
        else if (r.kind === "DISCARDED") s.wasted += num(r.quantity);
      }
      for (const o of l.offers) {
        // A post past its end date (the lot's best-before) can't sell any more: what's left on it has gone off.
        if (o.availableUntil && toIso(o.availableUntil) < day) s.wasted += num(o.available);
        else s.onMarket += num(o.available);
        s.sold += num(o.taken);
        for (const r of o.requests) if (stillTaken(r)) s.revenue += num(r.quantity) * num(r.unitPrice);
      }
      s.paid = s.received * price;
      s.inStockValue = s.inStock * price;
      s.usedCost = s.used * price;
      s.onMarketCost = s.onMarket * price;
      s.soldCost = s.sold * price;
      s.wasteCost = s.wasted * price;
      s.marketProfit = s.revenue - s.soldCost;
      return roundSplit({
        ...s,
        lotId: l.id,
        code: l.code,
        productId: l.productId,
        product: l.productName,
        category: l.categoryName,
        unit: l.unit,
        supplierName: l.supplierName,
        stockedAt: toIso(l.stockedAt),
        state,
        unitPrice: price,
        costKnown: paidPer !== null,
      });
    });

    const keyOf = (productId: string | null, name: string, unit: string) => `${productId ?? name.toLowerCase()}|${unit}`;
    const products = new Map<string, StockFinanceProductDto>();
    const product = (productId: string | null, name: string, category: string | null, unit: string) => {
      const key = keyOf(productId, name, unit);
      let p = products.get(key);
      if (!p) products.set(key, (p = { ...emptySplit(), productId, product: name, category, unit, lots: 0, toPay: 0 }));
      return p;
    };
    for (const l of lots) {
      const p = product(l.productId, l.product, l.category, l.unit);
      p.lots++;
      for (const k of SPLIT_KEYS) p[k] += l[k];
    }

    const totals = {
      paid: 0, inStockValue: 0, usedCost: 0, onMarketCost: 0, soldCost: 0, revenue: 0, marketProfit: 0, wasteCost: 0,
      toPayAgreed: 0, toPayPending: 0, unpricedIncoming: 0,
      unpricedLots: lots.filter((l) => !l.costKnown).length,
    };
    const priced = incoming.map((s) => {
      const amount = s.unitPrice === null ? null : money(s.quantity * s.unitPrice);
      if (amount === null) totals.unpricedIncoming++;
      else {
        if (s.status === "AGREED") totals.toPayAgreed += amount;
        else totals.toPayPending += amount;
        product(s.productId, s.product, s.category, s.unit).toPay += amount;
      }
      return { ...s, amount };
    });
    for (const l of lots) for (const k of ["paid", "inStockValue", "usedCost", "onMarketCost", "soldCost", "revenue", "marketProfit", "wasteCost"] as const) totals[k] += l[k];
    for (const k of Object.keys(totals) as (keyof typeof totals)[]) if (k !== "unpricedIncoming" && k !== "unpricedLots") totals[k] = money(totals[k]);

    return {
      totals,
      byProduct: [...products.values()]
        .map((p) => ({ ...roundSplit(p), toPay: money(p.toPay) }))
        .sort((a, b) => b.paid + b.toPay - (a.paid + a.toPay) || a.product.localeCompare(b.product)),
      lots,
      incoming: priced,
    };
  }
}
