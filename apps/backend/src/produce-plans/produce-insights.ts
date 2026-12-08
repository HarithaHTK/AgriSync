import { PRODUCE_PLAN_STATUSES, type ProducePlanDto, type ProducePlanStatusName } from "./dto/produce-plan.dto.js";

/** Weeks in the harvest outlook. */
export const OUTLOOK_WEEKS = 8;
const TIME_ZONE = "Asia/Colombo";
const GROWING = new Set<ProducePlanStatusName>(["PLANNED", "PLANTED", "GROWING"]);

export interface ProduceProductInsight {
  product: string;
  unit: string;
  plans: number;
  growing: number;
  harvested: number;
  failed: number;
  atRisk: number;
  expected: number;
  committed: number;
  uncommitted: number;
  onMarket: number;
  harvestedQuantity: number;
  yieldPct: number | null;
  nextHarvest: string | null;
}

export interface ProduceOutlookWeek {
  weekStart: string;
  items: { product: string; unit: string; expected: number; committed: number }[];
}

export interface ProduceInsights {
  products: ProduceProductInsight[];
  statuses: Record<ProducePlanStatusName, number>;
  outlook: ProduceOutlookWeek[];
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/** Today's date in Sri Lanka as YYYY-MM-DD. */
export const sriLankaToday = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(now);

/** A YYYY-MM-DD date plus some days. */
function addDays(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * A supplier's produce at a glance, from their plans: per product (in its unit) what's growing, committed to buyers,
 * on the market, harvested (and the yield against what was expected), failed or at risk; how many plans are in each
 * status; and what comes to harvest in each of the next 8 weeks. A crop still growing past its harvest start counts
 * in the first week.
 */
export function produceInsights(plans: ProducePlanDto[], today = sriLankaToday()): ProduceInsights {
  const byProduct = new Map<string, ProduceProductInsight & { harvestedExpected: number }>();
  const statuses = Object.fromEntries(PRODUCE_PLAN_STATUSES.map((s) => [s, 0])) as Record<ProducePlanStatusName, number>;
  const weekStarts = Array.from({ length: OUTLOOK_WEEKS }, (_, i) => addDays(today, i * 7));
  const end = addDays(today, OUTLOOK_WEEKS * 7);
  const weeks = weekStarts.map(() => new Map<string, ProduceOutlookWeek["items"][number]>());

  for (const plan of plans) {
    statuses[plan.status]++;
    const key = `${plan.product.toLowerCase()}\u0000${plan.unit}`;
    let p = byProduct.get(key);
    if (!p) {
      p = {
        product: plan.product,
        unit: plan.unit,
        plans: 0,
        growing: 0,
        harvested: 0,
        failed: 0,
        atRisk: 0,
        expected: 0,
        committed: 0,
        uncommitted: 0,
        onMarket: 0,
        harvestedQuantity: 0,
        yieldPct: null,
        nextHarvest: null,
        harvestedExpected: 0,
      };
      byProduct.set(key, p);
    }
    p.plans++;
    if (plan.risk) p.atRisk++;
    p.onMarket += plan.offers.reduce((n, o) => n + (o.status === "OPEN" ? o.available : 0), 0);

    if (GROWING.has(plan.status)) {
      p.growing++;
      p.expected += plan.expectedQuantity;
      p.committed += plan.committed;
      p.uncommitted += Math.max(0, plan.expectedQuantity - plan.committed);
      if (!p.nextHarvest || plan.harvestFrom < p.nextHarvest) p.nextHarvest = plan.harvestFrom;
      if (plan.harvestFrom < end) {
        // Overdue harvests show in the first week.
        const i = plan.harvestFrom < today ? 0 : Math.floor((Date.parse(plan.harvestFrom) - Date.parse(today)) / (7 * 86_400_000));
        const item = weeks[i].get(key) ?? { product: plan.product, unit: plan.unit, expected: 0, committed: 0 };
        item.expected += plan.expectedQuantity;
        item.committed += plan.committed;
        weeks[i].set(key, item);
      }
    } else if (plan.status === "HARVESTED") {
      p.harvested++;
      p.harvestedQuantity += plan.harvestedQuantity ?? 0;
      p.harvestedExpected += plan.expectedQuantity;
    } else {
      p.failed++;
    }
  }

  const products = [...byProduct.values()]
    .map(({ harvestedExpected, ...p }) => ({
      ...p,
      expected: round(p.expected),
      committed: round(p.committed),
      uncommitted: round(p.uncommitted),
      onMarket: round(p.onMarket),
      harvestedQuantity: round(p.harvestedQuantity),
      yieldPct: harvestedExpected > 0 ? Math.round((p.harvestedQuantity / harvestedExpected) * 1000) / 10 : null,
    }))
    .sort((a, b) => b.expected - a.expected || b.harvestedQuantity - a.harvestedQuantity || a.product.localeCompare(b.product));

  const outlook = weekStarts.map((weekStart, i) => ({
    weekStart,
    items: [...weeks[i].values()]
      .map((it) => ({ ...it, expected: round(it.expected), committed: round(it.committed) }))
      .sort((a, b) => b.expected - a.expected),
  }));

  return { products, statuses, outlook };
}
