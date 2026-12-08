import { buyerProblemOf, ORDER_TERMS_INCLUDE, orderTerms } from "../common/order-terms.js";
import { toDate, toIso } from "../consumption/consumption.rollup.js";
import type { Prisma, User } from "../generated/prisma/client.js";
import { GROWING_STATUSES } from "../produce-plans/produce-plans.service.js";
import { EXPIRING_DAYS, today } from "../stock/stock.service.js";
import { DUE_DAYS, HARVEST_DUE_DAYS } from "./notification-types.js";
import { notify, type Notice } from "./notify.js";

const ahead = (days: number) => {
  const d = toDate(today());
  d.setUTCDate(d.getUTCDate() + days);
  return d;
};

/**
 * Writes the user's reminders that are due and not yet written. There is no scheduled job: this runs when the app asks
 * for the count or the list, which is the only time an in-app reminder can be seen.
 */
export async function writeReminders(db: Prisma.TransactionClient, user: User): Promise<void> {
  const from = toDate(today());
  const due = { gte: from, lte: ahead(DUE_DAYS) };
  const [orders, supplies, plans, lots] = await Promise.all([
    db.sellerOrder.findMany({
      where: {
        sellerId: user.id,
        status: { in: ["IN_PROGRESS", "READY"] },
        OR: [{ date: due }, { request: { date: due } }],
      },
      include: ORDER_TERMS_INCLUDE,
    }),
    db.supply.findMany({
      where: { userId: user.id, status: { in: ["PENDING", "AGREED"] }, date: due },
      include: { demand: { select: { productName: true, unit: true } } },
    }),
    db.producePlan.findMany({
      where: { userId: user.id, status: { in: [...GROWING_STATUSES] }, harvestFrom: { gte: from, lte: ahead(HARVEST_DUE_DAYS) } },
    }),
    db.stockLot.findMany({
      where: { userId: user.id, remaining: { gt: 0 }, bestBefore: { gte: from, lte: ahead(EXPIRING_DAYS) } },
    }),
  ]);

  // The date is in each key, so a delivery or harvest that moves is reminded of again.
  const notices: Notice[] = [
    ...orders.flatMap((o): Notice[] => {
      const t = orderTerms(o);
      if (buyerProblemOf(t)) return [];
      return [
        {
          userId: user.id,
          type: "ORDER_DUE",
          target: "ORDER",
          targetId: o.id,
          product: t.productName,
          quantity: t.quantity,
          unit: t.unit,
          date: t.date,
          dedupeKey: `ORDER_DUE:${o.id}:${toIso(t.date)}`,
        },
      ];
    }),
    ...supplies.map((s): Notice => ({
      userId: user.id,
      type: "DELIVERY_DUE",
      target: "INCOMING",
      targetId: s.id,
      actorName: s.supplierName,
      product: s.demand.productName,
      quantity: s.quantity,
      unit: s.demand.unit,
      date: s.date,
      dedupeKey: `DELIVERY_DUE:${s.id}:${toIso(s.date)}`,
    })),
    ...plans.map((p): Notice => ({
      userId: user.id,
      type: "HARVEST_DUE",
      target: "CROP",
      targetId: p.id,
      product: p.productName,
      quantity: p.expectedQuantity,
      unit: p.unit,
      date: p.harvestFrom,
      dedupeKey: `HARVEST_DUE:${p.id}:${toIso(p.harvestFrom)}`,
    })),
    ...lots.map((l): Notice => ({
      userId: user.id,
      type: "STOCK_EXPIRING",
      target: "STOCK_LOT",
      targetId: l.id,
      product: l.productName,
      quantity: l.remaining,
      unit: l.unit,
      date: l.bestBefore,
      dedupeKey: `STOCK_EXPIRING:${l.id}:${toIso(l.bestBefore!)}`,
    })),
  ];
  await notify(db, ...notices);
}
