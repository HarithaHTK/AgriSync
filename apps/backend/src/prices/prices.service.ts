import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, type User } from "../generated/prisma/client.js";
import { type ImportPreviewDto, type ImportResultDto, readImportCsv, toPreview } from "../common/import.js";
import { checkPeriodDate, toDate, toIso } from "../consumption/consumption.rollup.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { checkPriceRows, PRICE_COLUMNS, PRICE_REQUIRED } from "./prices-import.js";
import type { CreatePriceDto, ListPricesQueryDto, PriceDto, UpdatePriceDto } from "./dto/price.dto.js";

const PRICE_INCLUDE = { product: { select: { name: true, category: { select: { name: true } } } } } as const;
type PriceRow = Prisma.ProductPriceGetPayload<{ include: typeof PRICE_INCLUDE }>;

const toDto = (p: PriceRow): PriceDto => ({
  id: p.id,
  productId: p.productId,
  product: p.product.name,
  category: p.product.category?.name ?? null,
  date: toIso(p.date),
  unit: p.unit,
  unitPrice: p.unitPrice.toNumber(),
  source: p.source,
  updatedAt: p.updatedAt.toISOString(),
});

/** A product + day whose daily consumption changed. */
export interface PriceKey {
  productId: string;
  date: string; // YYYY-MM-DD
}

type Db = Prisma.TransactionClient | PrismaService;

/** Turns a duplicate (product, day) into a readable 409. */
async function oncePerDay<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new ConflictException("A price for this product on this day already exists. Edit it instead.");
    }
    throw e;
  }
}

/** Each buyer/seller's daily unit-price log. Every query is scoped to the caller. */
@Injectable()
export class PricesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Validates a YYYY-MM-DD day; rejects impossible dates and future days. */
  private day(date: string): Date {
    const result = checkPeriodDate("DAILY", date);
    if (!("error" in result)) return toDate(result.start);
    throw new BadRequestException(result.error === "Choose a valid date." ? result.error : "You can't add a price for a future day.");
  }

  async list(user: User, query: ListPricesQueryDto): Promise<PriceDto[]> {
    const rows = await this.prisma.productPrice.findMany({
      where: {
        userId: user.id,
        ...(query.productId ? { productId: query.productId } : {}),
        ...(query.from || query.to
          ? { date: { ...(query.from ? { gte: toDate(query.from) } : {}), ...(query.to ? { lte: toDate(query.to) } : {}) } }
          : {}),
      },
      orderBy: [{ date: "desc" }, { product: { name: "asc" } }],
      include: PRICE_INCLUDE,
    });
    return rows.map(toDto);
  }

  async create(user: User, dto: CreatePriceDto): Promise<PriceDto> {
    const date = this.day(dto.date);
    const product = await this.prisma.product.findFirst({ where: { id: dto.productId, userId: user.id }, select: { id: true } });
    if (!product) throw new BadRequestException("Choose one of your products.");

    const created = await oncePerDay(() =>
      this.prisma.productPrice.create({
        data: { userId: user.id, productId: dto.productId, date, unit: dto.unit, unitPrice: dto.unitPrice, source: "MANUAL" },
        include: PRICE_INCLUDE,
      }),
    );
    return toDto(created);
  }

  /** Any edit marks the price MANUAL, so later consumption changes won't overwrite it. */
  async update(user: User, id: string, dto: UpdatePriceDto): Promise<PriceDto> {
    const existing = await this.prisma.productPrice.findFirst({ where: { id, userId: user.id }, select: { id: true } });
    if (!existing) throw new NotFoundException("Price not found.");

    const { date, ...fields } = dto;
    const updated = await oncePerDay(() =>
      this.prisma.productPrice.update({
        where: { id },
        data: { ...fields, ...(date ? { date: this.day(date) } : {}), source: "MANUAL" },
        include: PRICE_INCLUDE,
      }),
    );
    return toDto(updated);
  }

  async remove(user: User, id: string): Promise<void> {
    const { count } = await this.prisma.productPrice.deleteMany({ where: { id, userId: user.id } });
    if (!count) throw new NotFoundException("Price not found.");
  }

  // ---- CSV import ----

  private async checkImport(user: User, csv: string) {
    const { rows, warnings } = readImportCsv(csv, PRICE_COLUMNS, PRICE_REQUIRED);
    const [products, prices] = await Promise.all([
      this.prisma.product.findMany({ where: { userId: user.id }, select: { id: true, name: true, unit: true } }),
      this.prisma.productPrice.findMany({
        where: { userId: user.id },
        select: { id: true, productId: true, date: true, unit: true, unitPrice: true },
      }),
    ]);
    const existing = prices.map((p) => ({ ...p, date: toIso(p.date), unitPrice: p.unitPrice.toNumber() }));
    return { checked: checkPriceRows(rows, products, existing), warnings };
  }

  /** Validates a price CSV without saving anything. */
  async previewImport(user: User, csv: string): Promise<ImportPreviewDto> {
    const { checked, warnings } = await this.checkImport(user, csv);
    return toPreview(PRICE_COLUMNS, checked, warnings);
  }

  /**
   * Re-validates the CSV and saves the accepted rows as MANUAL prices in one transaction: creates new products
   * once each, replaces prices already logged for those days, and adds the rest.
   */
  async importCsv(user: User, csv: string): Promise<ImportResultDto> {
    const { checked } = await this.checkImport(user, csv);
    const accepted = checked.flatMap((c) => (c.ok ? [c.value] : []));
    if (!accepted.length) throw new BadRequestException("No valid rows to import. Fix the rejected rows and upload again.");

    const replacing = accepted.filter((v) => v.replacesId);
    const createdProducts = await this.prisma.$transaction(
      async (tx) => {
        const newIds = new Map<string, string>();
        const created: string[] = [];
        for (const v of accepted) {
          if (v.productId || newIds.has(v.productName.toLowerCase())) continue;
          const p = await tx.product.create({ data: { userId: user.id, name: v.productName, unit: v.unit } });
          newIds.set(v.productName.toLowerCase(), p.id);
          created.push(p.name);
        }
        for (const v of replacing) {
          await tx.productPrice.update({
            where: { id: v.replacesId! },
            data: { unit: v.unit, unitPrice: v.unitPrice, source: "MANUAL" },
          });
        }
        await tx.productPrice.createMany({
          data: accepted
            .filter((v) => !v.replacesId)
            .map((v) => ({
              userId: user.id,
              productId: v.productId ?? newIds.get(v.productName.toLowerCase())!,
              date: toDate(v.date),
              unit: v.unit,
              unitPrice: v.unitPrice,
              source: "MANUAL" as const,
            })),
        });
        return created;
      },
      { timeout: 30_000 },
    );
    return {
      imported: accepted.length,
      skipped: checked.length - accepted.length,
      createdProducts,
      replaced: replacing.length,
    };
  }

  /**
   * Re-derives CONSUMPTION prices for days whose daily consumption changed: total spent ÷ total quantity,
   * unit from the latest record. MANUAL prices are never touched. A CONSUMPTION price whose day has
   * no daily records left is removed.
   */
  async syncFromConsumption(db: Db, userId: string, keys: PriceKey[]): Promise<void> {
    const keyOf = (productId: string, date: string) => `${productId}:${date}`;
    const wanted = new Map(keys.map((k) => [keyOf(k.productId, k.date), k]));
    if (!wanted.size) return;

    // Two reads for the whole batch (a superset by product × day), narrowed to the wanted keys below.
    const productIds = [...new Set(keys.map((k) => k.productId))];
    const days = [...new Set(keys.map((k) => k.date))].map(toDate);
    const [records, prices] = await Promise.all([
      db.consumptionRecord.findMany({
        where: { userId, period: "DAILY", productId: { in: productIds }, periodStart: { in: days } },
        orderBy: { createdAt: "desc" },
        select: { productId: true, periodStart: true, quantity: true, amountSpent: true, unit: true },
      }),
      db.productPrice.findMany({ where: { userId, productId: { in: productIds }, date: { in: days } } }),
    ]);

    const totals = new Map<string, { quantity: Prisma.Decimal; spent: Prisma.Decimal; unit: string }>();
    for (const r of records) {
      const key = keyOf(r.productId!, toIso(r.periodStart));
      if (!wanted.has(key)) continue;
      const t = totals.get(key);
      if (t) {
        t.quantity = t.quantity.add(r.quantity);
        t.spent = t.spent.add(r.amountSpent);
      } else {
        totals.set(key, { quantity: r.quantity, spent: r.amountSpent, unit: r.unit }); // newest record's unit
      }
    }
    const existing = new Map(prices.map((p) => [keyOf(p.productId, toIso(p.date)), p]));

    const toCreate: Prisma.ProductPriceCreateManyInput[] = [];
    const toDelete: string[] = [];
    for (const [key, { productId, date }] of wanted) {
      const price = existing.get(key);
      if (price?.source === "MANUAL") continue;
      const t = totals.get(key);
      if (!t || t.quantity.isZero()) {
        if (price) toDelete.push(price.id);
        continue;
      }
      const unitPrice = t.spent.div(t.quantity).toDecimalPlaces(2);
      if (!price) {
        toCreate.push({ userId, productId, date: toDate(date), unit: t.unit, unitPrice, source: "CONSUMPTION" });
      } else if (!price.unitPrice.equals(unitPrice) || price.unit !== t.unit) {
        await db.productPrice.update({ where: { id: price.id }, data: { unitPrice, unit: t.unit } });
      }
    }
    if (toCreate.length) await db.productPrice.createMany({ data: toCreate, skipDuplicates: true });
    if (toDelete.length) await db.productPrice.deleteMany({ where: { id: { in: toDelete } } });
  }
}
