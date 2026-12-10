/** Which Market tab an offer belongs on: STOCK (produce on hand) or PRODUCED (a supplier's own crop, not stock yet). */
export const MARKET_SECTIONS = ["STOCK", "PRODUCED"] as const;
export type MarketSection = (typeof MARKET_SECTIONS)[number];

/**
 * Buyers' and sellers' posts are always stock. A supplier's post is stock once it's backed by stock: posted from a
 * lot (incl. a crop's post that moved into its lot at harvest) or listed from a stock purchase. Otherwise it's produce.
 * See D20 in docs/qa/business-rule-decisions.md.
 */
export function marketSectionOf(o: { posterRole: string; stockLotId: string | null; listedFromStock: boolean }): MarketSection {
  if (o.posterRole !== "SUPPLIER") return "STOCK";
  return o.stockLotId || o.listedFromStock ? "STOCK" : "PRODUCED";
}
