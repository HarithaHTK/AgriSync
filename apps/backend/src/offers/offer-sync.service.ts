import { Injectable } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { fromMilli, milli } from "../supply-demand/demand.mapper.js";
import { factsOf, notify } from "../notifications/notify.js";

type Db = Prisma.TransactionClient | PrismaService;

export const ACCEPTED_INCLUDE = {
  supplyRequest: {
    select: {
      targetOrderId: true,
      supply: { select: { status: true } },
      order: { select: { status: true } },
      piece: { select: { status: true } },
    },
  },
} as const satisfies Prisma.OfferRequestInclude;
export type AcceptedRow = Prisma.OfferRequestGetPayload<{ include: typeof ACCEPTED_INCLUDE }>;

/**
 * Whether an accepted request still holds its quantity: a seller's deal while its piece exists and isn't cancelled;
 * a buyer's deal while their supply exists and isn't cancelled and the poster's order isn't cancelled; a seller's
 * stock purchase always (also once it's linked to one of their orders or stock demands).
 */
export function stillTaken(r: AcceptedRow): boolean {
  const sr = r.supplyRequest;
  // A seller's stock purchase: no order or demand to follow, so it holds its quantity for good.
  if (r.forStock) return true;
  // A stock purchase the seller later linked to one of their orders or stock demands: still theirs for good.
  if (!sr) return !!(r.orderId || r.demandId);
  if (sr.targetOrderId) return !!sr.piece && sr.piece.status !== "CANCELLED";
  return !!sr.supply && sr.supply.status !== "CANCELLED" && sr.order?.status !== "CANCELLED";
}

/**
 * Keeps a produce offer's taken / available in step with the deals made from it. Lives in its own module so
 * SupplyDemandService and OrdersService can call it when supplies, orders or pieces change, without a module cycle.
 */
@Injectable()
export class OfferSyncService {
  /**
   * Recomputes taken and available. An open offer with nothing left closes (automatically) and its pending requests
   * are cancelled; an automatically closed one reopens when quantity frees up. A poster's own close stays.
   */
  async syncOffer(db: Db, offerId: string): Promise<void> {
    const offer = await db.produceOffer.findUnique({ where: { id: offerId } });
    if (!offer) return;
    const accepted = await db.offerRequest.findMany({ where: { offerId, status: "ACCEPTED" }, include: ACCEPTED_INCLUDE });
    const taken = accepted.filter(stillTaken).reduce((n, r) => n + milli(r.quantity.toNumber()), 0);
    const available = Math.max(0, milli(offer.quantity.toNumber()) - taken);

    let status = offer.status;
    let autoClosed = offer.autoClosed;
    if (status === "OPEN" && available === 0) [status, autoClosed] = ["CLOSED", true];
    else if (status === "CLOSED" && autoClosed && available > 0) [status, autoClosed] = ["OPEN", false];

    const unchanged =
      taken === milli(offer.taken.toNumber()) && available === milli(offer.available.toNumber()) && status === offer.status;
    if (unchanged) return;

    if (status === "CLOSED" && offer.status === "OPEN") await this.cancelPending(db, offerId);
    await db.produceOffer.update({
      where: { id: offerId },
      data: {
        taken: fromMilli(taken),
        available: fromMilli(available),
        status,
        autoClosed,
        ...(status !== offer.status ? { closedAt: status === "CLOSED" ? new Date() : null } : {}),
      },
    });
  }

  async syncOffers(db: Db, offerIds: Iterable<string>): Promise<void> {
    for (const id of new Set(offerIds)) await this.syncOffer(db, id);
  }

  /** Offers with accepted deals on this demand (read them before deleting the demand). */
  async offersForDemand(db: Db, demandId: string): Promise<string[]> {
    const rows = await db.offerRequest.findMany({
      where: { demandId, status: "ACCEPTED", offerId: { not: null } },
      select: { offerId: true },
    });
    return rows.map((r) => r.offerId!);
  }

  async syncForDemand(db: Db, demandId: string): Promise<void> {
    await this.syncOffers(db, await this.offersForDemand(db, demandId));
  }

  /** After an order's status or pieces change: offers the order is filling, and offers its pieces came from. */
  async syncForOrder(db: Db, orderId: string): Promise<void> {
    const rows = await db.offerRequest.findMany({
      where: {
        status: "ACCEPTED",
        offerId: { not: null },
        OR: [{ orderId }, { supplyRequest: { order: { id: orderId } } }],
      },
      select: { offerId: true },
    });
    await this.syncOffers(
      db,
      rows.map((r) => r.offerId!),
    );
  }

  /** Requests still waiting on an offer that closed or is going away are cancelled (the rows stay for the requester). */
  async cancelPending(db: Db, offerId: string, { tell = true } = {}): Promise<void> {
    const waiting = await db.offerRequest.findMany({
      where: { offerId, status: "PENDING" },
      include: { poster: { select: { id: true, firstName: true, lastName: true } } },
    });
    await db.offerRequest.updateMany({
      where: { offerId, status: "PENDING" },
      data: { status: "CANCELLED", decidedAt: new Date() },
    });
    if (!tell) return;
    await notify(
      db,
      ...waiting.map((r) => ({
        userId: r.requesterId,
        type: "REQUEST_CLOSED" as const,
        target: "MY_REQUEST" as const,
        targetId: r.id,
        actor: r.poster,
        ...factsOf(r),
      })),
    );
  }
}
