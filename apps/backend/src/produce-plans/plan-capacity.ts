/**
 * Business rules for selling a crop before it is harvested (pure functions, unit tested in test/unit).
 *
 * A produce plan's expected harvest is a capacity, not stock. Its market offers together may promise at most that
 * capacity: an offer that is open or a draft promises its whole quantity; a closed offer promises only what was
 * actually taken from it. Quantities are compared in milli-units (3 decimals), like the rest of the backend.
 */

type Qty = number | { toNumber(): number };
const num = (q: Qty) => (typeof q === "number" ? q : q.toNumber());
const milli = (q: Qty) => Math.round(num(q) * 1000);

export interface PlanOfferLike {
  id: string;
  status: string;
  quantity: Qty;
  taken: Qty;
}

/** What one offer promises from the plan, in milli-units. */
export const promisedMilli = (o: PlanOfferLike) => (o.status === "CLOSED" ? milli(o.taken) : milli(o.quantity));

/** What the plan's offers promise together (optionally leaving one offer out), in milli-units. */
export const planPromisedMilli = (offers: PlanOfferLike[], exceptOfferId: string | null = null) =>
  offers.filter((o) => o.id !== exceptOfferId).reduce((n, o) => n + promisedMilli(o), 0);

/** What buyers and sellers have actually committed to (accepted requests), in milli-units. */
export const planTakenMilli = (offers: { taken: Qty }[]) => offers.reduce((n, o) => n + milli(o.taken), 0);

/** How much more the plan can still promise on the market, in milli-units (never below 0). */
export const planHeadroomMilli = (expected: Qty, offers: PlanOfferLike[], exceptOfferId: string | null = null) =>
  Math.max(0, milli(expected) - planPromisedMilli(offers, exceptOfferId));

export type PlanRisk = "FAILED" | "SHORTFALL" | null;

/**
 * Whether deals made on a plan's future harvest are at risk: the crop FAILED, or it was HARVESTED short of what was
 * committed. Shown to both sides so they can cancel or source elsewhere; nothing is cancelled automatically.
 */
export function planRiskOf(plan: { status: string; harvestedQuantity: Qty | null }, offers: { taken: Qty }[]): PlanRisk {
  if (plan.status === "FAILED") return planTakenMilli(offers) > 0 ? "FAILED" : null;
  if (plan.status === "HARVESTED" && plan.harvestedQuantity !== null && milli(plan.harvestedQuantity) < planTakenMilli(offers)) {
    return "SHORTFALL";
  }
  return null;
}

/** Statuses of a crop still in the ground: its offers are "upcoming" (pre-harvest) produce. */
export const PRE_HARVEST = ["PLANNED", "PLANTED", "GROWING"] as const;
export const isPreHarvest = (status: string) => (PRE_HARVEST as readonly string[]).includes(status);
