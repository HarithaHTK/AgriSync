import type { Prisma } from "../generated/prisma/client.js";

/** Tables whose rows are locked to serialize check-then-write business rules. */
type LockableTable = "land_requests" | "demands" | "seller_orders" | "produce_plans" | "produce_offers" | "offer_requests" | "supply_requests" | "users";

/**
 * Locks one row (SELECT … FOR UPDATE) until the transaction ends. Concurrent transactions that lock the same row wait,
 * and because Postgres runs READ COMMITTED, every query made after the lock sees what they committed. Lock the row a
 * rule is about (the demand, order, plan or request), then read and check, then write: two users can then never both
 * pass a capacity check that only one of them fits.
 *
 * Lock in one global order so transactions can't deadlock: land request → plan → offer → request → demand / order.
 */
export async function lockRow(tx: Prisma.TransactionClient, table: LockableTable, id: string): Promise<void> {
  await tx.$queryRawUnsafe(`SELECT 1 FROM "${table}" WHERE id = $1::uuid FOR UPDATE`, id);
}
