import type { Prisma } from "../generated/prisma/client.js";
import { periodEnd, toIso } from "../consumption/consumption.rollup.js";
import type { DemandDto, DemandStatusName } from "./dto/demand.dto.js";

/** How a demand is loaded wherever it is turned into a DemandDto (supply & demand, and the feed). */
export const DEMAND_INCLUDE = {
  product: { select: { category: { select: { name: true } } } },
  portions: { orderBy: { dueDate: "asc" } },
  supplies: {
    select: { quantity: true, portionId: true, status: true, request: { select: { id: true } }, fromTrade: { select: { id: true } } },
  },
} as const satisfies Prisma.DemandInclude;
export type DemandRow = Prisma.DemandGetPayload<{ include: typeof DEMAND_INCLUDE }>;

/** Quantities have 3 decimals; compare them as whole thousandths to avoid float error. */
export const milli = (n: number) => Math.round(n * 1000);
export const fromMilli = (n: number) => n / 1000;

function statusOf(quantity: number, supplied: number): DemandStatusName {
  const [q, s] = [milli(quantity), milli(supplied)];
  if (s === 0) return "PENDING";
  if (s < q) return "PARTIAL";
  return s === q ? "FULFILLED" : "OVER";
}

/** Supplied counts only SUPPLIED; committed counts everything except CANCELLED (in thousandths). */
interface Totals {
  supplied: number;
  agreed: number;
  pending: number;
}
const committedOf = (t: Totals) => t.supplied + t.agreed + t.pending;
const total0 = (): Totals => ({ supplied: 0, agreed: 0, pending: 0 });

/** What still has no supplier: quantity − committed, never below 0. */
const notArranged = (quantity: number, committed: number) => fromMilli(Math.max(0, milli(quantity) - committed));

export function toDemandDto(d: DemandRow): DemandDto {
  const quantity = d.quantity.toNumber();
  const total = total0();
  const byPortion = new Map<string, Totals>();
  for (const s of d.supplies) {
    if (s.status === "CANCELLED") continue;
    const key = s.status === "SUPPLIED" ? "supplied" : s.status === "AGREED" ? "agreed" : "pending";
    const q = milli(s.quantity.toNumber());
    total[key] += q;
    if (s.portionId) {
      const t = byPortion.get(s.portionId) ?? { supplied: 0, agreed: 0, pending: 0 };
      t[key] += q;
      byPortion.set(s.portionId, t);
    }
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
      supplied: fromMilli(byPortion.get(p.id)?.supplied ?? 0),
      committed: fromMilli(committedOf(byPortion.get(p.id) ?? total0())),
      notArranged: notArranged(p.quantity.toNumber(), committedOf(byPortion.get(p.id) ?? total0())),
    })),
    notes: d.notes,
    supplied: fromMilli(total.supplied),
    agreed: fromMilli(total.agreed),
    pending: fromMilli(total.pending),
    committed: fromMilli(committedOf(total)),
    notArranged: notArranged(quantity, committedOf(total)),
    status: statusOf(quantity, fromMilli(total.supplied)),
    createdAt: d.createdAt.toISOString(),
  };
}

