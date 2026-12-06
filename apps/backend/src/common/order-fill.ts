import type { Prisma } from "../generated/prisma/client.js";
import { milli } from "../supply-demand/demand.mapper.js";

/**
 * What fills a seller's order: pieces from suppliers (not cancelled) and batches from the seller's own stock (stock
 * allocations not cancelled). A piece the seller received into stock became a lot; what of it went to the order is
 * one of those allocations, so the piece itself no longer counts (it would be counted twice).
 */
export const PIECE_FILL_SELECT = {
  quantity: true,
  status: true,
  stockLot: { select: { id: true } },
} as const satisfies Prisma.OrderPieceSelect;

/** Include this in every order query that works out how much is still open. */
export const ORDER_STOCK_INCLUDE = {
  stockAllocations: { where: { cancelledAt: null }, select: { covered: true } },
} as const satisfies Prisma.SellerOrderInclude;

type FillRow = {
  pieces: { id?: string; quantity: Prisma.Decimal; status: string; stockLot?: { id: string } | null }[];
  stockAllocations?: { covered: Prisma.Decimal }[];
  request?: { quantity: Prisma.Decimal; offerRequest?: { offer: { stockLotId: string | null } | null } | null } | null;
};

/** A piece that counts toward its order: not cancelled and not received into stock. */
export const countsTowardOrder = (p: { status: string; stockLot?: { id: string } | null }) => p.status !== "CANCELLED" && !p.stockLot;

/** From the seller's own stock, in milli-units. */
export const fromStockMilli = (o: FillRow) => (o.stockAllocations ?? []).reduce((n, a) => n + milli(a.covered.toNumber()), 0);

/** Pieces that count toward the order, in milli-units (optionally leaving one piece out). */
export const piecesMilli = (o: FillRow, exceptPieceId: string | null = null) =>
  o.pieces
    .filter((p) => countsTowardOrder(p) && (exceptPieceId === null || p.id !== exceptPieceId))
    .reduce((n, p) => n + milli(p.quantity.toNumber()), 0);

/**
 * A deal on a market post made from a stock lot (e.g. a buyer selling excess): its stock was set aside from the lot when
 * it was posted (a MARKET release), so the whole order is already sourced. In milli-units.
 */
export const fromMarketPostMilli = (o: FillRow) =>
  o.request?.offerRequest?.offer?.stockLotId ? milli(o.request.quantity.toNumber()) : 0;

/** Everything assigned to the order, in milli-units: pieces, stock from the owner's lots, and stock set aside on a market post. */
export const assignedMilli = (o: FillRow, exceptPieceId: string | null = null) =>
  piecesMilli(o, exceptPieceId) + fromStockMilli(o) + fromMarketPostMilli(o);
