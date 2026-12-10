import { randomInt } from "node:crypto";
import { BadRequestException, Injectable } from "@nestjs/common";
import { Prisma } from "../generated/prisma/client.js";
import { toIso } from "../consumption/consumption.rollup.js";

/** Crockford base32 without look-alikes (no I, L, O, U), so codes are easy to read off a label. */
const CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** A fresh code like LOT-261203-7KQ4MD: a prefix, the day (YYMMDD) and 6 random characters. */
export function newCode(prefix: "LOT" | "REL", day: Date): string {
  const ymd = toIso(day).slice(2).replaceAll("-", "");
  let suffix = "";
  for (let i = 0; i < 6; i++) suffix += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return `${prefix}-${ymd}-${suffix}`;
}

type SupplyForLot = {
  id: string;
  userId: string;
  supplierName: string;
  quantity: Prisma.Decimal;
  demand: { productId: string | null; productName: string; unit: string };
};

/** A new lot: where it came from and what it holds. */
export type NewLot = {
  userId: string;
  source: { supplyId: string } | { offerRequestId: string } | { pieceId: string } | { tradeRequestId: string } | { producePlanId: string } | { manual: true };
  productId: string | null;
  productName: string;
  unit: string;
  supplierName: string;
  quantity: Prisma.Decimal | number;
  stockedAt: Date;
  notes: string | null;
};

/** Releases that still count: a cancelled release gave its quantity back, so it doesn't lock the lot. */
const ACTIVE = { where: { cancelledAt: null } } as const;

const USED_MESSAGE = "Stock from this delivery was already released from My stocks, so it can't be changed or un-delivered.";

/**
 * Keeps stock lots in step with where they came from: a buyer's supply becomes a lot when it is delivered (SUPPLIED),
 * a seller's purchase or order piece when they receive it into stock. The lot goes away again when that is undone,
 * as long as nothing was released from it yet.
 * Every method runs inside the caller's transaction.
 */
@Injectable()
export class StockLotsService {
  /** Creates the lot for a supply that was just marked SUPPLIED on `stockedAt`. */
  async createForSupply(tx: Prisma.TransactionClient, supply: SupplyForLot, stockedAt: Date): Promise<void> {
    await this.createLot(tx, {
      userId: supply.userId,
      source: { supplyId: supply.id },
      productId: supply.demand.productId,
      productName: supply.demand.productName,
      unit: supply.demand.unit,
      supplierName: supply.supplierName,
      quantity: supply.quantity,
      stockedAt,
      notes: null,
    });
  }

  /**
   * Creates a lot with a fresh LOT code. The product links by id when given, else to the owner's product of the same
   * name (so a seller's stock still groups by product), and the category is copied from it.
   */
  async createLot(tx: Prisma.TransactionClient, lot: NewLot): Promise<{ id: string; code: string }> {
    const product = lot.productId
      ? await tx.product.findUnique({ where: { id: lot.productId }, select: { id: true, category: { select: { name: true } } } })
      : "supplyId" in lot.source
        ? null
        : await tx.product.findFirst({
            where: { userId: lot.userId, name: { equals: lot.productName, mode: "insensitive" } },
            select: { id: true, category: { select: { name: true } } },
          });
    for (let attempt = 0; ; attempt++) {
      const code = newCode("LOT", lot.stockedAt);
      if (attempt < 5 && (await tx.stockLot.findUnique({ where: { code }, select: { id: true } }))) continue;
      return tx.stockLot.create({
        data: {
          code,
          userId: lot.userId,
          ...lot.source,
          productId: product?.id ?? null,
          productName: lot.productName,
          categoryName: product?.category?.name ?? null,
          unit: lot.unit,
          supplierName: lot.supplierName,
          quantity: lot.quantity,
          remaining: lot.quantity,
          stockedAt: lot.stockedAt,
          notes: lot.notes,
        },
        select: { id: true, code: true },
      });
    }
  }

  /** Throws when stock was already released from the lot of a seller's purchase or order piece. */
  async assertSourceUntouched(tx: Prisma.TransactionClient, where: { offerRequestId: string } | { pieceId: string }): Promise<void> {
    const lot = await tx.stockLot.findFirst({ where, select: { _count: { select: { releases: ACTIVE } } } });
    if (lot && lot._count.releases > 0) {
      throw new BadRequestException("Stock from this delivery was already used from your stock (assigned, sold or wasted), so it can't be undone.");
    }
  }

  /** Removes the lot of a seller's purchase or order piece when receiving it is undone. Refuses once stock was used. */
  async removeForSource(tx: Prisma.TransactionClient, where: { offerRequestId: string } | { pieceId: string }): Promise<void> {
    await this.assertSourceUntouched(tx, where);
    await tx.stockLot.deleteMany({ where });
  }

  /** Throws when stock was already released from the supply's lot (so the delivery can't be undone). */
  async assertUntouched(tx: Prisma.TransactionClient, supplyId: string): Promise<void> {
    const lot = await tx.stockLot.findUnique({ where: { supplyId }, select: { _count: { select: { releases: ACTIVE } } } });
    if (lot && lot._count.releases > 0) throw new BadRequestException(USED_MESSAGE);
  }

  /** Throws when stock was already released from a lot of any of the demand's supplies (so it can't be deleted). */
  async assertDemandUntouched(tx: Prisma.TransactionClient, demandId: string): Promise<void> {
    const used = await tx.stockLot.count({ where: { supply: { demandId }, releases: { some: { cancelledAt: null } } } });
    if (used > 0) {
      throw new BadRequestException("Stock delivered for this demand was already released from My stocks, so it can't be deleted.");
    }
  }

  /** Removes the supply's lot when its delivery is undone. Refuses once stock was released from it. */
  async removeForSupply(tx: Prisma.TransactionClient, supplyId: string): Promise<void> {
    await this.assertUntouched(tx, supplyId);
    await tx.stockLot.deleteMany({ where: { supplyId } });
  }

  /**
   * Moves a crop's open market post into the lot its harvest became (see D5/D20): `setAside` is taken from the lot as a
   * MARKET release, as when posting from My stocks, and the post is backed by the lot from then on. A post with
   * nothing sold yet moves as it is (its pending requests stay on it). A post that already sold part of the crop
   * closes at what it sold (those deals stay plan deals, filled from the lot like any order) and a new post carries the
   * rest, with the pending requests moved onto it. Returns the id of the post now on sale.
   */
  async moveOfferIntoLot(
    tx: Prisma.TransactionClient,
    lot: { id: string; code: string; supplierName: string; stockedAt: Date },
    offerId: string,
    setAside: Prisma.Decimal,
  ): Promise<string> {
    const offer = await tx.produceOffer.findUniqueOrThrow({ where: { id: offerId } });
    const { count } = await tx.stockLot.updateMany({ where: { id: lot.id, remaining: { gte: setAside } }, data: { remaining: { decrement: setAside } } });
    if (!count) throw new BadRequestException("The harvest changed meanwhile. Reload and try again.");
    let postId = offer.id;
    if (offer.taken.gt(0)) {
      await tx.produceOffer.update({ where: { id: offer.id }, data: { status: "CLOSED", autoClosed: false, closedAt: new Date() } });
      const post = await tx.produceOffer.create({
        data: {
          userId: offer.userId,
          productName: offer.productName,
          category: offer.category,
          unit: offer.unit,
          quantity: setAside,
          unitPrice: offer.unitPrice,
          availableFrom: offer.availableFrom,
          availableUntil: offer.availableUntil,
          location: offer.location,
          notes: offer.notes,
          available: setAside,
          status: "OPEN",
          visibleTo: offer.visibleTo,
          stockLotId: lot.id,
        },
        select: { id: true },
      });
      postId = post.id;
      await tx.offerRequest.updateMany({ where: { offerId: offer.id, status: "PENDING" }, data: { offerId: postId } });
    } else {
      await tx.produceOffer.update({
        where: { id: offer.id },
        data: { quantity: setAside, available: setAside, stockLotId: lot.id, producePlanId: null, autoClosed: false },
      });
    }
    const remaining = await tx.stockLot.findUniqueOrThrow({ where: { id: lot.id }, select: { remaining: true } });
    await tx.stockRelease.create({
      data: {
        lotId: lot.id,
        lotCode: lot.code,
        supplierName: lot.supplierName,
        stockedAt: lot.stockedAt,
        kind: "MARKET",
        quantity: setAside,
        remainingAfter: remaining.remaining,
        reason: "Posted before harvest",
        offerId: postId,
      },
    });
    return postId;
  }

  /**
   * Gives a market post's unsold quantity (offer.available) back to the lot it was posted from. The MARKET release
   * shrinks to what sold. Nothing sold: the release is cancelled and the offer deleted. Otherwise the offer closes at
   * what sold. No-op for offers not posted from stock. Used by "take back" and when the poster deletes the offer.
   */
  async returnFromOffer(tx: Prisma.TransactionClient, offerId: string, opts: { deleteIfUnsold?: boolean } = { deleteIfUnsold: true }): Promise<void> {
    const offer = await tx.produceOffer.findUnique({ where: { id: offerId }, include: { stockRelease: true } });
    if (!offer?.stockLotId) return;
    const back = offer.available;
    if (back.gt(0)) await tx.stockLot.update({ where: { id: offer.stockLotId }, data: { remaining: { increment: back } } });
    const sold = offer.taken;
    if (offer.stockRelease) {
      await tx.stockRelease.update({
        where: { id: offer.stockRelease.id },
        data: sold.gt(0) ? { quantity: sold } : { cancelledAt: new Date(), offerId: null },
      });
    }
    if (sold.lte(0)) {
      if (opts.deleteIfUnsold) await tx.produceOffer.delete({ where: { id: offerId } });
    } else {
      await tx.produceOffer.update({
        where: { id: offerId },
        data: { quantity: sold, available: 0, status: "CLOSED", autoClosed: false, closedAt: new Date() },
      });
    }
  }

  /**
   * Cancels a release from stock: claims it (so two cancels can't both put stock back), then every lot gets its quantity
   * back. Returns false when it was already cancelled. Used for buyers' releases and sellers' order assignments.
   */
  async cancelAllocation(tx: Prisma.TransactionClient, allocationId: string, reason: string | null): Promise<boolean> {
    const now = new Date();
    const { count } = await tx.stockAllocation.updateMany({
      where: { id: allocationId, cancelledAt: null },
      data: { cancelledAt: now, cancelReason: reason },
    });
    if (count === 0) return false;
    const releases = await tx.stockRelease.findMany({ where: { allocationId, cancelledAt: null } });
    for (const r of releases) {
      if (r.lotId) await tx.stockLot.update({ where: { id: r.lotId }, data: { remaining: { increment: r.quantity } } });
      await tx.stockRelease.update({ where: { id: r.id }, data: { cancelledAt: now } });
    }
    return true;
  }

  /** Cancels every open stock assignment of an order (when the order is cancelled), so the lots get their stock back. */
  async cancelForOrder(tx: Prisma.TransactionClient, orderId: string, reason: string): Promise<void> {
    const open = await tx.stockAllocation.findMany({ where: { orderId, cancelledAt: null }, select: { id: true } });
    for (const a of open) await this.cancelAllocation(tx, a.id, reason);
  }

  /** Copies edits of a delivered supply (quantity, day, supplier) onto its lot. */
  async syncFromSupply(
    tx: Prisma.TransactionClient,
    supply: { id: string; quantity: Prisma.Decimal; date: Date; supplierName: string },
  ): Promise<void> {
    const lot = await tx.stockLot.findUnique({ where: { supplyId: supply.id }, include: { _count: { select: { releases: ACTIVE } } } });
    if (!lot) return;
    const changed = !lot.quantity.equals(supply.quantity) || toIso(lot.stockedAt) !== toIso(supply.date);
    if (changed && lot._count.releases > 0) throw new BadRequestException(USED_MESSAGE);
    await tx.stockLot.update({
      where: { id: lot.id },
      data: {
        supplierName: supply.supplierName,
        ...(changed ? { quantity: supply.quantity, remaining: supply.quantity, stockedAt: supply.date } : {}),
      },
    });
  }
}
