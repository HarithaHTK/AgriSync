import type { Prisma } from "../generated/prisma/client.js";

/**
 * Links the placeholder trader with this user's email (if there is one) to the user: every trader pointing at the
 * placeholder now points at the user instead, and the placeholder is removed. An owner who already has a trader for
 * this user keeps it; their placeholder trader is only unlinked from the placeholder. Run inside the transaction that
 * creates the user or changes their email.
 */
export async function claimPlaceholder(tx: Prisma.TransactionClient, user: { id: string; email: string }): Promise<void> {
  const placeholder = await tx.placeholderTrader.findUnique({ where: { email: user.email.toLowerCase() }, select: { id: true } });
  if (!placeholder) return;
  const traders = await tx.trader.findMany({ where: { placeholderId: placeholder.id }, select: { id: true, ownerId: true } });
  const owners = traders.map((t) => t.ownerId);
  const alreadyLinked = new Set(
    (await tx.trader.findMany({ where: { userId: user.id, ownerId: { in: owners } }, select: { ownerId: true } })).map((t) => t.ownerId),
  );
  const link = traders.filter((t) => !alreadyLinked.has(t.ownerId) && t.ownerId !== user.id).map((t) => t.id);
  if (link.length) await tx.trader.updateMany({ where: { id: { in: link } }, data: { userId: user.id, placeholderId: null } });
  // Deleting the placeholder clears placeholderId on the rest (onDelete: SetNull).
  await tx.placeholderTrader.delete({ where: { id: placeholder.id } });
}
