import { Prisma } from "../generated/prisma/client.js";
import { toIso } from "../consumption/consumption.rollup.js";

/** The fields allocation looks at. */
export interface AllocatableLot {
  id: string;
  remaining: Prisma.Decimal;
  bestBefore: Date | null;
  stockedAt: Date;
}

export interface PlannedLine<L extends AllocatableLot> {
  lot: L;
  take: Prisma.Decimal;
}

export interface Plan<L extends AllocatableLot> {
  lines: PlannedLine<L>[];
  covered: Prisma.Decimal;
  shortfall: Prisma.Decimal;
  available: Prisma.Decimal;
  expired: L[];
  awaitingInspection: L[];
}

/**
 * Batch-level allocation: covers `quantity` from lots that are inspected (have a best-before), still good on
 * `today` (best-before today or later) and not empty. Smallest batches are released first, then the next
 * smallest, so big batches stay whole and are easy to sell if they aren't needed. Ties go to the lot whose
 * best-before comes first, then the one stocked first.
 */
export function planAllocation<L extends AllocatableLot>(lots: L[], quantity: Prisma.Decimal, today: string): Plan<L> {
  const expired: L[] = [];
  const awaitingInspection: L[] = [];
  const usable: L[] = [];
  for (const lot of lots) {
    if (lot.remaining.lte(0)) continue;
    if (!lot.bestBefore) awaitingInspection.push(lot);
    else if (toIso(lot.bestBefore) < today) expired.push(lot);
    else usable.push(lot);
  }
  usable.sort(
    (a, b) =>
      a.remaining.comparedTo(b.remaining) ||
      a.bestBefore!.getTime() - b.bestBefore!.getTime() ||
      a.stockedAt.getTime() - b.stockedAt.getTime() ||
      a.id.localeCompare(b.id),
  );

  const lines: PlannedLine<L>[] = [];
  let left = quantity;
  for (const lot of usable) {
    if (left.lte(0)) break;
    const take = Prisma.Decimal.min(lot.remaining, left);
    lines.push({ lot, take });
    left = left.sub(take);
  }
  const available = usable.reduce((sum, l) => sum.add(l.remaining), new Prisma.Decimal(0));
  return { lines, covered: quantity.sub(left), shortfall: left, available, expired, awaitingInspection };
}
