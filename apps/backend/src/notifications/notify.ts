import type { Prisma } from "../generated/prisma/client.js";
import { categoryOf, type NotificationTargetName, type NotificationTypeName } from "./notification-types.js";

export interface Notice {
  /** Who is told. */
  userId: string;
  type: NotificationTypeName;
  target?: NotificationTargetName;
  targetId?: string | null;
  /** Who did it. A person is never told about their own action. */
  actor?: { id?: string | null; firstName: string; lastName: string };
  actorName?: string;
  product: string;
  quantity?: Prisma.Decimal | number | null;
  unit?: string | null;
  date?: Date | null;
  note?: string | null;
  /** Reminders: the same key is written once per user. */
  dedupeKey?: string;
}

/**
 * Writes notifications, leaving out categories their reader switched off. Pass the transaction that made the change, so
 * neither exists without the other.
 */
export async function notify(db: Prisma.TransactionClient, ...notices: Notice[]): Promise<void> {
  const wanted = notices.filter((n) => n.userId !== n.actor?.id);
  if (!wanted.length) return;
  const users = await db.user.findMany({
    where: { id: { in: [...new Set(wanted.map((n) => n.userId))] } },
    select: { id: true, notificationsOff: true },
  });
  const off = new Map(users.map((u) => [u.id, new Set(u.notificationsOff)]));
  const data = wanted
    .filter((n) => off.has(n.userId) && !off.get(n.userId)!.has(categoryOf(n.type)))
    .map(({ actor, actorName, targetId, target, ...n }) => ({
      ...n,
      target: targetId ? (target ?? null) : null,
      targetId: targetId ?? null,
      actorName: actorName ?? (actor ? `${actor.firstName} ${actor.lastName}`.trim() : null),
    }));
  if (data.length) await db.notification.createMany({ data, skipDuplicates: true });
}

/** The facts a request carries, for the notifications about it. */
export const factsOf = (r: { productName: string; quantity: Prisma.Decimal; unit: string; date: Date }) => ({
  product: r.productName,
  quantity: r.quantity,
  unit: r.unit,
  date: r.date,
});
