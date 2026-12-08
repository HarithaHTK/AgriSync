import { Prisma } from "../generated/prisma/client.js";

/**
 * What an order is for. Market orders take their terms from the accepted supply request (and the buyer's supply);
 * off-market orders carry their own, for one of the seller's traders. Include this in order queries that read terms.
 */
export const ORDER_TERMS_INCLUDE = {
  request: {
    include: {
      buyer: { select: { id: true, firstName: true, lastName: true } },
      supply: { select: { id: true, status: true } },
      piece: { select: { id: true, status: true } },
      // Deals on a market post made from a stock lot: the stock was set aside from that lot when it was posted.
      offerRequest: { select: { offer: { select: { stockLotId: true, stockLot: { select: { code: true } } } } } },
      demand: { select: { product: { select: { category: { select: { name: true } } } } } },
    },
  },
  trader: { select: { id: true, name: true, phone: true } },
} as const satisfies Prisma.SellerOrderInclude;

type TermsRow = Prisma.SellerOrderGetPayload<{ include: typeof ORDER_TERMS_INCLUDE }>;
/** Any order row that has the terms included (other fields and includes may vary). */
export type WithTerms = Pick<TermsRow, "request" | "trader" | "productName" | "unit" | "quantity" | "unitPrice" | "date">;

export interface OrderTerms {
  source: "MARKET" | "MANUAL";
  productName: string;
  unit: string;
  quantity: Prisma.Decimal;
  unitPrice: Prisma.Decimal;
  /** Agreed delivery day. */
  date: Date;
  period: "DAILY" | "WEEKLY" | "MONTHLY";
  periodStart: Date;
  portionDueDate: Date | null;
  category: string | null;
  /** Who it's for: the market buyer's name or the trader's name. */
  buyerName: string;
  /** Market orders: the buyer. */
  buyer: { id: string; firstName: string; lastName: string } | null;
  /** Off-market orders: the trader. */
  trader: { id: string; name: string; phone: string | null } | null;
  /** Market orders: the buyer's supply this order delivers (null when the buyer removed it). */
  supply: { id: string; status: "PENDING" | "AGREED" | "SUPPLIED" | "CANCELLED" } | null;
  /**
   * Supplier orders: the piece of a seller's order this order fills. A supplier who agrees to supply part of a seller's
   * order gets an order of its own, so it can fill it from its stock like any other order.
   */
  piece: { id: string; status: "PENDING" | "CONFIRMED" | "RECEIVED" | "CANCELLED" } | null;
}

const ZERO = new Prisma.Decimal(0);

export function orderTerms(o: WithTerms): OrderTerms {
  const r = o.request;
  if (r) {
    return {
      source: "MARKET",
      productName: r.productName,
      unit: r.unit,
      quantity: r.quantity,
      unitPrice: r.unitPrice,
      date: r.date,
      period: r.period,
      periodStart: r.periodStart,
      portionDueDate: r.portionDueDate,
      category: r.demand?.product?.category?.name ?? null,
      buyerName: `${r.buyer.firstName} ${r.buyer.lastName}`.trim(),
      buyer: r.buyer,
      trader: null,
      supply: r.supply,
      piece: r.piece,
    };
  }
  const date = o.date ?? new Date(0);
  return {
    source: "MANUAL",
    productName: o.productName ?? "",
    unit: o.unit ?? "",
    quantity: o.quantity ?? ZERO,
    unitPrice: o.unitPrice ?? ZERO,
    date,
    period: "DAILY",
    periodStart: date,
    portionDueDate: null,
    category: null,
    buyerName: o.trader?.name ?? "",
    buyer: null,
    trader: o.trader,
    supply: null,
    piece: null,
  };
}

/**
 * Why an order can't take more suppliers or stock because of the buyer, or null. Market orders need the buyer's supply
 * still there and not cancelled; off-market orders have no buyer supply to check.
 */
export function buyerProblemOf(t: {
  source: OrderTerms["source"];
  supply: Pick<NonNullable<OrderTerms["supply"]>, "status"> | null;
  piece: Pick<NonNullable<OrderTerms["piece"]>, "status"> | null;
}): string | null {
  if (t.source === "MANUAL") return null;
  if (t.piece) return t.piece.status === "CANCELLED" ? "The seller cancelled this part of their order." : null;
  if (!t.supply || t.supply.status === "CANCELLED") return "The buyer cancelled or removed this supply.";
  return null;
}
