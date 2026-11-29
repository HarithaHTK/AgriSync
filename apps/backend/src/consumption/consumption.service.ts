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
import type { ConsumptionPeriodName, ConsumptionRowDto, CreateConsumptionDto } from "./dto/consumption.dto.js";

const toEntry = (r: ConsumptionRecord): EntryLike => ({
  id: r.id,
  period: r.period,
  periodStart: toIso(r.periodStart),
  product: r.product,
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

    const created = await this.prisma.$transaction(
      dto.items.map((item) =>
        this.prisma.consumptionRecord.create({
          data: { ...item, userId: user.id, period: dto.period, periodStart: toDate(start) },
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

  async remove(user: User, id: string): Promise<void> {
    const { count } = await this.prisma.consumptionRecord.deleteMany({ where: { id, userId: user.id } });
    if (!count) throw new NotFoundException("Consumption record not found.");
  }
}
