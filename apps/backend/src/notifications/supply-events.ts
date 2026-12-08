import type { Prisma, User } from "../generated/prisma/client.js";
import { factsOf, notify } from "./notify.js";

/**
 * Tells the seller or supplier with an open order for a supply that its receiver cancelled or received it. Call before
 * the supply is deleted, which cuts the link to the order.
 */
export async function tellSupplier(
  db: Prisma.TransactionClient,
  supplyId: string,
  type: "SUPPLY_CANCELLED" | "RECEIVED",
  actor: User,
): Promise<void> {
  const req = await db.supplyRequest.findUnique({ where: { supplyId }, include: { order: { select: { id: true, status: true } } } });
  if (req?.order?.status !== "IN_PROGRESS" && req?.order?.status !== "READY") return;
  await notify(db, { userId: req.sellerId, type, target: "ORDER", targetId: req.order.id, actor, ...factsOf(req) });
}
