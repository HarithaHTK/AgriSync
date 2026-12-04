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

/** Releases that still count: a cancelled release gave its quantity back, so it doesn't lock the lot. */
const ACTIVE = { where: { cancelledAt: null } } as const;

const USED_MESSAGE = "Stock from this delivery was already released from My stocks, so it can't be changed or un-delivered.";

/**
 * Keeps a buyer's stock lots in step with their supplies: a supply becomes a lot when it is delivered (SUPPLIED),
 * and the lot goes away again when the delivery is undone, as long as nothing was released from it yet.
 * Every method runs inside the caller's transaction.
 */
@Injectable()
export class StockLotsService {
  /** Creates the lot for a supply that was just marked SUPPLIED on `stockedAt`. */
  async createForSupply(tx: Prisma.TransactionClient, supply: SupplyForLot, stockedAt: Date): Promise<void> {
    const product = supply.demand.productId
      ? await tx.product.findUnique({ where: { id: supply.demand.productId }, select: { category: { select: { name: true } } } })
      : null;
    for (let attempt = 0; ; attempt++) {
      const code = newCode("LOT", stockedAt);
      if (attempt < 5 && (await tx.stockLot.findUnique({ where: { code }, select: { id: true } }))) continue;
      await tx.stockLot.create({
        data: {
          code,
          userId: supply.userId,
          supplyId: supply.id,
          productId: supply.demand.productId,
          productName: supply.demand.productName,
          categoryName: product?.category?.name ?? null,
          unit: supply.demand.unit,
          supplierName: supply.supplierName,
          quantity: supply.quantity,
          remaining: supply.quantity,
          stockedAt,
        },
      });
      return;
    }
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
