import type { Prisma } from "../generated/prisma/client.js";

/**
 * What a stock lot cost per unit is kept on the record the lot came from: a buyer's delivered supply, a seller's market
 * purchase (offer request), an off-market purchase (trade request) or an order piece received into stock. Every place
 * that values stock (order margins, stock finance) selects and reads it the same way, through these two.
 */
export const LOT_COST_SELECT = {
  supply: { select: { unitPrice: true } },
  offerRequest: { select: { unitPrice: true } },
  tradeRequest: { select: { unitPrice: true } },
  piece: { select: { unitPrice: true } },
} as const satisfies Prisma.StockLotSelect;

type Price = { unitPrice: Prisma.Decimal | null } | null;
export type CostedLot = { supply?: Price; offerRequest?: Price; tradeRequest?: Price; piece?: Price } | null | undefined;

/**
 * The lot's purchase price per unit, or null when unknown (e.g. a supplier's own harvest, or a purchase entered
 * without a price). Callers must treat null as "cost unknown", never as free.
 */
export const lotUnitCost = (lot: CostedLot): Prisma.Decimal | null =>
  lot?.supply?.unitPrice ?? lot?.offerRequest?.unitPrice ?? lot?.tradeRequest?.unitPrice ?? lot?.piece?.unitPrice ?? null;
