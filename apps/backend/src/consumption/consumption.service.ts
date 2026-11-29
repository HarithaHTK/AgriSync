import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { ConsumptionRecord, User } from "../generated/prisma/client.js";
import { type ImportPreviewDto, type ImportResultDto, readImportCsv, toPreview } from "../common/import.js";
import { PricesService } from "../prices/prices.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { CONSUMPTION_COLUMNS, CONSUMPTION_REQUIRED, checkConsumptionRows } from "./consumption-import.js";
import {
  calculatedMonths,
  calculatedWeeks,
  checkPeriodDate,
  type EntryLike,
  sortRows,
  toDate,
  toEnteredRow,
  toIso,
} from "./consumption.rollup.js";
import type {
  ConsumptionPeriodName,
  ConsumptionRowDto,
  CreateConsumptionDto,
  UpdateConsumptionDto,
} from "./dto/consumption.dto.js";

const PRODUCT_INCLUDE = { product: { select: { name: true, category: { select: { name: true } } } } } as const;
type RecordWithProduct = ConsumptionRecord & { product: { name: string; category: { name: string } | null } | null };

/** Shows the product's current name; falls back to the name stored when it was recorded (product deleted). */
const toEntry = (r: RecordWithProduct): EntryLike => ({
  id: r.id,
  period: r.period,
  periodStart: toIso(r.periodStart),
  productId: r.productId,
  product: r.product?.name ?? r.productName,
  category: r.product?.category?.name ?? null,
  unit: r.unit,
  quantity: r.quantity.toNumber(),
  amountSpent: r.amountSpent.toNumber(),
});

/** Consumption records for buyers/sellers, plus the weekly/monthly rollups calculated from them. */
@Injectable()
export class ConsumptionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly prices: PricesService,
  ) {}

  /** Validates a YYYY-MM-DD date and returns the start of its period; rejects impossible dates and future periods. */
  private periodStartFor(period: ConsumptionPeriodName, date: string): string {
    const result = checkPeriodDate(period, date);
    if ("error" in result) throw new BadRequestException(result.error);
    return result.start;
  }

  async create(user: User, dto: CreateConsumptionDto): Promise<ConsumptionRowDto[]> {
    const start = this.periodStartFor(dto.period, dto.date);

    const ids = [...new Set(dto.items.map((i) => i.productId))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: ids }, userId: user.id },
      select: { id: true, name: true },
    });
    const names = new Map(products.map((p) => [p.id, p.name]));
    if (names.size !== ids.length) throw new BadRequestException("Choose one of your products.");

    const created = await this.prisma.$transaction(async (tx) => {
      const rows = [];
      for (const { productId, quantity, unit, amountSpent } of dto.items) {
        rows.push(
          await tx.consumptionRecord.create({
            data: {
              userId: user.id,
              period: dto.period,
              periodStart: toDate(start),
              productId,
              productName: names.get(productId)!,
              quantity,
              unit,
              amountSpent,
            },
            include: PRODUCT_INCLUDE,
          }),
        );
      }
      if (dto.period === "DAILY") {
        await this.prices.syncFromConsumption(tx, user.id, ids.map((productId) => ({ productId, date: start })));
      }
      return rows;
    });
    return created.map((r) => toEnteredRow(toEntry(r)));
  }

  async list(user: User, period: ConsumptionPeriodName): Promise<ConsumptionRowDto[]> {
    // Weekly rollups need daily records; monthly rollups need daily + weekly.
    const needed: ConsumptionPeriodName[] =
      period === "DAILY" ? ["DAILY"] : period === "WEEKLY" ? ["DAILY", "WEEKLY"] : ["DAILY", "WEEKLY", "MONTHLY"];
    const records = await this.prisma.consumptionRecord.findMany({
      where: { userId: user.id, period: { in: needed } },
      orderBy: [{ periodStart: "desc" }, { createdAt: "asc" }],
      include: PRODUCT_INCLUDE,
    });
    const entries = records.map(toEntry);
    const of = (p: ConsumptionPeriodName) => entries.filter((e) => e.period === p);

    const entered = of(period).map(toEnteredRow);
    const calculated =
      period === "WEEKLY"
        ? calculatedWeeks(of("DAILY"))
        : period === "MONTHLY"
          ? calculatedMonths(of("DAILY"), of("WEEKLY"))
          : [];
    return sortRows([...entered, ...calculated]);
  }

  async update(user: User, id: string, dto: UpdateConsumptionDto): Promise<ConsumptionRowDto> {
    const record = await this.prisma.consumptionRecord.findFirst({ where: { id, userId: user.id } });
    if (!record) throw new NotFoundException("Consumption record not found.");

    let productName: string | undefined;
    if (dto.productId !== undefined && dto.productId !== record.productId) {
      const product = await this.prisma.product.findFirst({
        where: { id: dto.productId, userId: user.id },
        select: { name: true },
      });
      if (!product) throw new BadRequestException("Choose one of your products.");
      productName = product.name;
    }

    const { date, ...fields } = dto;
    const periodStart = date ? toDate(this.periodStartFor(record.period, date)) : undefined;

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.consumptionRecord.update({
        where: { id },
        data: { ...fields, ...(productName ? { productName } : {}), ...(periodStart ? { periodStart } : {}) },
        include: PRODUCT_INCLUDE,
      });
      if (record.period === "DAILY") {
        // The old day/product may lose its price and the new one may gain one.
        const keys = [record, row].flatMap((r) => (r.productId ? [{ productId: r.productId, date: toIso(r.periodStart) }] : []));
        await this.prices.syncFromConsumption(tx, user.id, keys);
      }
      return row;
    });
    return toEnteredRow(toEntry(updated));
  }

  // ---- CSV import ----

  private async checkImport(user: User, csv: string) {
    const { rows, warnings } = readImportCsv(csv, CONSUMPTION_COLUMNS, CONSUMPTION_REQUIRED);
    const headers = Object.keys(rows[0]?.values ?? {});
    if (!headers.includes("unit_price") && !headers.includes("amount_spent")) {
      throw new BadRequestException(
        `Missing column: unit_price or amount_spent. The first row must be the header: ${CONSUMPTION_COLUMNS.join(",")}.`,
      );
    }
    const [products, records] = await Promise.all([
      this.prisma.product.findMany({ where: { userId: user.id }, select: { id: true, name: true, unit: true } }),
      this.prisma.consumptionRecord.findMany({
        where: { userId: user.id, productId: { not: null } },
        select: { period: true, periodStart: true, productId: true },
      }),
    ]);
    const keys = new Set(records.map((r) => `${r.period}:${toIso(r.periodStart)}:${r.productId}`));
    return { checked: checkConsumptionRows(rows, products, keys), warnings };
  }

  /** Validates a consumption CSV without saving anything. */
  async previewImport(user: User, csv: string): Promise<ImportPreviewDto> {
    const { checked, warnings } = await this.checkImport(user, csv);
    return toPreview(CONSUMPTION_COLUMNS, checked, warnings);
  }

  /** Re-validates the CSV and saves the accepted rows (creating new products once each) in one transaction. */
  async importCsv(user: User, csv: string): Promise<ImportResultDto> {
    const { checked } = await this.checkImport(user, csv);
    const accepted = checked.flatMap((c) => (c.ok ? [c.value] : []));
    if (!accepted.length) throw new BadRequestException("No valid rows to import. Fix the rejected rows and upload again.");

    const createdProducts = await this.prisma.$transaction(async (tx) => {
      const newIds = new Map<string, string>();
      const created: string[] = [];
      for (const v of accepted) {
        if (v.productId || newIds.has(v.productName.toLowerCase())) continue;
        const p = await tx.product.create({ data: { userId: user.id, name: v.productName, unit: v.unit } });
        newIds.set(v.productName.toLowerCase(), p.id);
        created.push(p.name);
      }
      await tx.consumptionRecord.createMany({
        data: accepted.map((v) => ({
          userId: user.id,
          period: v.period,
          periodStart: toDate(v.periodStart),
          productId: v.productId ?? newIds.get(v.productName.toLowerCase())!,
          productName: v.productName,
          quantity: v.quantity,
          unit: v.unit,
          amountSpent: v.amountSpent,
        })),
      });
      const daily = accepted.filter((v) => v.period === "DAILY");
      await this.prices.syncFromConsumption(
        tx,
        user.id,
        daily.map((v) => ({ productId: v.productId ?? newIds.get(v.productName.toLowerCase())!, date: v.periodStart })),
      );
      return created;
    }, { timeout: 30_000 });
    return { imported: accepted.length, skipped: checked.length - accepted.length, createdProducts };
  }

  async remove(user: User, id: string): Promise<void> {
    const record = await this.prisma.consumptionRecord.findFirst({ where: { id, userId: user.id } });
    if (!record) throw new NotFoundException("Consumption record not found.");
    await this.prisma.$transaction(async (tx) => {
      await tx.consumptionRecord.delete({ where: { id } });
      if (record.period === "DAILY" && record.productId) {
        await this.prices.syncFromConsumption(tx, user.id, [{ productId: record.productId, date: toIso(record.periodStart) }]);
      }
    });
  }
}
