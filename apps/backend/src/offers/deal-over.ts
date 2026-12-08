/** An accepted request on an offer, as far as needed to tell whether the deal still needs anything. Pure, for the unit tests. */
export interface DealState {
  purpose: "DEMAND" | "ORDER" | "STOCK";
  /** Stock deals: when the goods arrived. */
  receivedAt: Date | null;
  /** The seller's order for this deal. */
  order?: { status: string } | null;
  /** DEMAND: the requester's supply. Gone when they deleted it. */
  supply?: { status: string } | null;
  /** ORDER: the requester's piece. Gone when they removed it. */
  piece?: { status: string } | null;
}

/** What an accepted request on an offer was for. */
export const purposeOf = (r: { forStock: boolean; demandId: string | null; requester: { role: string } }): DealState["purpose"] =>
  r.forStock ? "STOCK" : r.demandId || r.requester.role === "BUYER" ? "DEMAND" : "ORDER";

/** Whether the goods arrived, or either side called the deal off. */
export function isDealOver(d: DealState): boolean {
  if (d.receivedAt) return true;
  if (d.order?.status === "DELIVERED" || d.order?.status === "CANCELLED") return true;
  if (d.purpose === "DEMAND") return !d.supply || d.supply.status === "SUPPLIED" || d.supply.status === "CANCELLED";
  if (d.purpose === "ORDER") return !d.piece || d.piece.status === "RECEIVED" || d.piece.status === "CANCELLED";
  return false;
}
