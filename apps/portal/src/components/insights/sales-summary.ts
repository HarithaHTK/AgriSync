import type { SellerOrder } from "@/lib/types";

/** Orders added up: how many, how much, what they earn and cost, and the margin. */
export type SalesSum = { orders: number; quantity: number; revenue: number; cost: number; margin: number; costIncomplete: boolean };

export type SalesProductRow = { key: string; product: string; unit: string; delivered: SalesSum; open: SalesSum };

export const emptySales = (): SalesSum => ({ orders: 0, quantity: 0, revenue: 0, cost: 0, margin: 0, costIncomplete: false });

const add = (s: SalesSum, o: SellerOrder) => {
  s.orders++;
  s.quantity += o.quantity;
  s.revenue += o.revenue;
  s.cost += o.cost;
  s.margin += o.margin;
  s.costIncomplete ||= o.costIncomplete;
};

/** LKR to 2 decimals. */
export const roundMoney = (n: number) => Math.round(n * 100) / 100;

/**
 * A seller's sales from their orders (cancelled ones left out): delivered (earned), open (still to deliver, and how many
 * aren't fully covered), by market vs off-market (delivered) and by product, biggest first.
 */
export function summarizeSales(orders: SellerOrder[]) {
  const delivered = emptySales();
  const open = emptySales();
  const bySource = { MARKET: emptySales(), MANUAL: emptySales() };
  const products = new Map<string, SalesProductRow>();
  let uncovered = 0;
  let count = 0;
  for (const o of orders) {
    if (o.status === "CANCELLED") continue;
    count++;
    const key = `${o.product.toLowerCase()}|${o.unit}`;
    const p = products.get(key) ?? { key, product: o.product, unit: o.unit, delivered: emptySales(), open: emptySales() };
    if (o.status === "DELIVERED") {
      add(delivered, o);
      add(p.delivered, o);
      add(bySource[o.source], o);
    } else {
      add(open, o);
      add(p.open, o);
      if (o.unassigned > 0) uncovered++;
    }
    products.set(key, p);
  }
  const byProduct = [...products.values()].sort((a, b) => b.delivered.revenue + b.open.revenue - (a.delivered.revenue + a.open.revenue));
  const marginPct = delivered.revenue ? Math.round((delivered.margin / delivered.revenue) * 1000) / 10 : 0;
  return { count, delivered, open, uncovered, bySource, byProduct, marginPct };
}
