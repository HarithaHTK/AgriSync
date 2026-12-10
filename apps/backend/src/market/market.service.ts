import { Injectable } from "@nestjs/common";
import { marketSectionOf } from "../offers/market-section.js";
import type { Prisma, User } from "../generated/prisma/client.js";
import { addDays, toIso, weekStart } from "../consumption/consumption.rollup.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type {
  MarketBalanceName,
  MarketInsightsDto,
  MarketProductInsightDto,
  MarketWeekDto,
  MarketWeekLineDto,
} from "./dto/market.dto.js";

/** Weeks on the timeline: this one and the next 7. */
const WEEKS = 8;
const today = () => toIso(new Date());
const num = (d: Prisma.Decimal) => d.toNumber();
/** Float sums of 3-decimal quantities, back to 3 decimals. */
const round3 = (n: number) => Math.round(n * 1000) / 1000;
/** LKR to 2 decimals. */
const money = (n: number) => Math.round(n * 100) / 100;
/** Products are per user, so the market groups by name and unit. */
const keyOf = (product: string, unit: string) => `${product.trim().toLowerCase()}|${unit.trim().toLowerCase()}`;

type Portion = { dueDate: string; quantity: number; remaining: number };
type Group = MarketProductInsightDto & {
  categories: Map<string, number>;
  requesterIds: Set<string>;
  sellerIds: Set<string>;
  priced: { qty: number; price: number }[];
};

function balanceOf(needed: number, forSale: number, coming: number): MarketBalanceName {
  if (needed <= 0) return "NO_DEMAND";
  if (needed <= forSale) return "COVERED";
  if (needed <= forSale + coming) return "COVERED_LATER";
  return "SHORT";
}

/** Adds a quantity to a week's line for a product (named as its group, so spellings match the product list). */
function addLine(lines: Map<string, MarketWeekLineDto>, g: { product: string; unit: string }, qty: number, fromProducers: number) {
  const key = keyOf(g.product, g.unit);
  const line = lines.get(key) ?? { product: g.product, unit: g.unit, quantity: 0, fromProducers: 0 };
  line.quantity += qty;
  line.fromProducers += fromProducers;
  lines.set(key, line);
}

@Injectable()
export class MarketService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The market at a glance: per product, what open demand posts still need, what open offers have for sale now and
   * what's coming (offers available from a later day), and whether that covers the need. Uses what the viewer can see
   * on the market plus their own posts and offers; only totals are returned, never who posted.
   * With `othersNeeds`, the user's own demand posts are left out: what they could supply to someone else.
   */
  async insights(user: User, othersNeeds = false): Promise<MarketInsightsDto> {
    const day = today();
    const seen = { OR: [{ visibleTo: { has: user.role } }, { userId: user.id }] };
    const [posts, offers] = await Promise.all([
      this.prisma.feedPost.findMany({
        where: { status: "OPEN", remaining: { gt: 0 }, ...(othersNeeds ? { visibleTo: { has: user.role }, userId: { not: user.id } } : seen) },
        select: { userId: true, productName: true, category: true, unit: true, remaining: true, arranged: true, dueDate: true, periodStart: true, portions: true },
      }),
      this.prisma.produceOffer.findMany({
        where: {
          status: "OPEN",
          available: { gt: 0 },
          OR: [{ availableUntil: null }, { availableUntil: { gte: new Date(`${day}T00:00:00.000Z`) } }],
          AND: [seen],
        },
        select: {
          userId: true, productName: true, category: true, unit: true, available: true, unitPrice: true, availableFrom: true,
          stockLotId: true, listedFrom: { select: { id: true } },
          user: { select: { role: true } },
        },
      }),
    ]);

    const groups = new Map<string, Group>();
    const group = (product: string, unit: string, category: string | null) => {
      const key = keyOf(product, unit);
      let g = groups.get(key);
      if (!g) {
        g = {
          product: product.trim(), category: null, unit: unit.trim(),
          needed: 0, arranged: 0, posts: 0, requesters: 0, neededBy: null,
          forSale: 0, offers: 0, sellers: 0, price: null, forSaleBy: { producers: 0, sellers: 0, buyers: 0 },
          coming: 0, comingFromProducers: 0, nextFrom: null, balance: 0, status: "NO_DEMAND",
          categories: new Map(), requesterIds: new Set(), sellerIds: new Set(), priced: [],
        };
        groups.set(key, g);
      }
      if (category) g.categories.set(category, (g.categories.get(category) ?? 0) + 1);
      return g;
    };

    // The timeline: this week and the next ones; anything needed earlier falls in this week.
    const first = weekStart(day);
    const weekKeys = Array.from({ length: WEEKS }, (_, i) => addDays(first, i * 7));
    const last = addDays(first, WEEKS * 7 - 1);
    const weeks = new Map(weekKeys.map((w) => [w, { coming: new Map<string, MarketWeekLineDto>(), needed: new Map<string, MarketWeekLineDto>() }]));
    const weekOf = (iso: string) => (iso > last ? null : weeks.get(iso < first ? first : weekStart(iso))!);

    for (const p of posts) {
      const g = group(p.productName, p.unit, p.category);
      const remaining = num(p.remaining);
      g.needed += remaining;
      g.arranged += num(p.arranged);
      g.posts++;
      g.requesterIds.add(p.userId);
      const portions = ((p.portions as unknown as Portion[]) ?? []).filter((x) => x.remaining > 0);
      const needs: { due: string; qty: number }[] = portions.length
        ? portions.map((x) => ({ due: x.dueDate, qty: x.remaining }))
        : [{ due: toIso(p.dueDate ?? p.periodStart), qty: remaining }];
      for (const n of needs) {
        if (!g.neededBy || n.due < g.neededBy) g.neededBy = n.due;
        const w = weekOf(n.due);
        if (w) addLine(w.needed, g, n.qty, 0);
      }
    }

    for (const o of offers) {
      const g = group(o.productName, o.unit, o.category);
      const qty = num(o.available);
      const from = toIso(o.availableFrom);
      // A supplier's post backed by stock counts as stock, as on the Market tabs (D20).
      const producer = marketSectionOf({ posterRole: o.user.role, stockLotId: o.stockLotId, listedFromStock: !!o.listedFrom }) === "PRODUCED";
      if (from <= day) {
        g.forSale += qty;
        g.offers++;
        g.sellerIds.add(o.userId);
        g.priced.push({ qty, price: num(o.unitPrice) });
        if (producer) g.forSaleBy.producers += qty;
        else if (o.user.role === "BUYER") g.forSaleBy.buyers += qty;
        else g.forSaleBy.sellers += qty;
      } else {
        g.coming += qty;
        if (producer) g.comingFromProducers += qty;
        if (!g.nextFrom || from < g.nextFrom) g.nextFrom = from;
        const w = weekOf(from);
        if (w) addLine(w.coming, g, qty, producer ? qty : 0);
      }
    }

    const order: Record<MarketBalanceName, number> = { SHORT: 0, COVERED_LATER: 1, COVERED: 2, NO_DEMAND: 3 };
    const products: MarketProductInsightDto[] = [...groups.values()]
      .map(({ categories, requesterIds, sellerIds, priced, ...g }) => {
        const pricedQty = priced.reduce((n, x) => n + x.qty, 0);
        return {
          ...g,
          category: [...categories].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
          requesters: requesterIds.size,
          sellers: sellerIds.size,
          needed: round3(g.needed),
          arranged: round3(g.arranged),
          forSale: round3(g.forSale),
          forSaleBy: { producers: round3(g.forSaleBy.producers), sellers: round3(g.forSaleBy.sellers), buyers: round3(g.forSaleBy.buyers) },
          coming: round3(g.coming),
          comingFromProducers: round3(g.comingFromProducers),
          price: priced.length
            ? {
                min: Math.min(...priced.map((x) => x.price)),
                max: Math.max(...priced.map((x) => x.price)),
                avg: money(priced.reduce((n, x) => n + x.qty * x.price, 0) / pricedQty),
              }
            : null,
          balance: round3(g.forSale + g.coming - g.needed),
          status: balanceOf(g.needed, g.forSale, g.coming),
        };
      })
      .sort((a, b) => order[a.status] - order[b.status] || a.balance - b.balance || b.needed - a.needed || a.product.localeCompare(b.product));

    const byUnit = new Map<string, { unit: string; needed: number; forSale: number; coming: number }>();
    for (const p of products) {
      const u = byUnit.get(p.unit) ?? { unit: p.unit, needed: 0, forSale: 0, coming: 0 };
      u.needed += p.needed;
      u.forSale += p.forSale;
      u.coming += p.coming;
      byUnit.set(p.unit, u);
    }
    const lines = (m: Map<string, MarketWeekLineDto>) =>
      [...m.values()].map((l) => ({ ...l, quantity: round3(l.quantity), fromProducers: round3(l.fromProducers) })).sort((a, b) => b.quantity - a.quantity);
    const timeline: MarketWeekDto[] = weekKeys.map((w) => ({ weekStart: w, coming: lines(weeks.get(w)!.coming), needed: lines(weeks.get(w)!.needed) }));

    return {
      totals: {
        productsInDemand: products.filter((p) => p.needed > 0).length,
        productsShort: products.filter((p) => p.status === "SHORT").length,
        productsForSale: products.filter((p) => p.forSale > 0).length,
        demandPosts: posts.length,
        offersForSale: offers.filter((o) => toIso(o.availableFrom) <= day).length,
        offersComing: offers.filter((o) => toIso(o.availableFrom) > day).length,
        nextFrom: products.reduce<string | null>((d, p) => (p.nextFrom && (!d || p.nextFrom < d) ? p.nextFrom : d), null),
        byUnit: [...byUnit.values()]
          .map((u) => ({ unit: u.unit, needed: round3(u.needed), forSale: round3(u.forSale), coming: round3(u.coming) }))
          .sort((a, b) => b.needed + b.forSale - (a.needed + a.forSale)),
      },
      products,
      weeks: timeline,
    };
  }
}
