import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { ConsumptionRecord, User } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  calculatedMonths,
  calculatedWeeks,
  type EntryLike,
  normalizeStart,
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
  constructor(private readonly prisma: PrismaService) {}

  async create(user: User, dto: CreateConsumptionDto): Promise<ConsumptionRowDto[]> {
    const start = normalizeStart(dto.period, dto.date);
    if (Number.isNaN(toDate(dto.date).getTime()) || toIso(toDate(dto.date)) !== dto.date) {
      throw new BadRequestException("Choose a valid date.");
    }
    if (start > toIso(new Date())) throw new BadRequestException("You can't add consumption for a future period.");

    const ids = [...new Set(dto.items.map((i) => i.productId))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: ids }, userId: user.id },
      select: { id: true, name: true },
    });
    const names = new Map(products.map((p) => [p.id, p.name]));
    if (names.size !== ids.length) throw new BadRequestException("Choose one of your products.");

    const created = await this.prisma.$transaction(
      dto.items.map(({ productId, quantity, unit, amountSpent }) =>
        this.prisma.consumptionRecord.create({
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
      ),
    );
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

    const updated = await this.prisma.consumptionRecord.update({
      where: { id },
      data: { ...dto, ...(productName ? { productName } : {}) },
      include: PRODUCT_INCLUDE,
    });
    return toEnteredRow(toEntry(updated));
  }

  async remove(user: User, id: string): Promise<void> {
    const { count } = await this.prisma.consumptionRecord.deleteMany({ where: { id, userId: user.id } });
    if (!count) throw new NotFoundException("Consumption record not found.");
  }
}
