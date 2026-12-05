import { type ArgumentsHost, Catch, ConflictException, HttpException } from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";

/** Postgres: deadlock_detected, serialization_failure, lock_not_available. Prisma: transaction write conflict. */
const CONFLICT_CODES = ["40P01", "40001", "55P03", "P2034"];

/** Whether an error (or anything in its cause chain) is a lock conflict between two concurrent transactions. */
export function isLockConflict(err: unknown, depth = 0): boolean {
  if (!err || typeof err !== "object" || depth > 5) return false;
  const e = err as { code?: unknown; message?: unknown; meta?: { code?: unknown }; cause?: unknown; originalCode?: unknown };
  const codes = [e.code, e.meta?.code, e.originalCode].filter((c): c is string => typeof c === "string");
  if (codes.some((c) => CONFLICT_CODES.includes(c))) return true;
  if (typeof e.message === "string" && /deadlock detected|could not serialize access/i.test(e.message)) return true;
  return isLockConflict(e.cause, depth + 1);
}

/**
 * Two users acting on the same stock, demand or order at the same moment are serialized with row locks (see lock.ts).
 * In the rare case Postgres has to break a deadlock, it rolls one transaction back completely; this tells that user to
 * retry (409) instead of showing a server error. Nothing was half-written.
 */
@Catch()
export class ConcurrencyFilter extends BaseExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    if (!(exception instanceof HttpException) && isLockConflict(exception)) {
      return super.catch(new ConflictException("Someone changed this at the same moment. Refresh and try again."), host);
    }
    return super.catch(exception, host);
  }
}
