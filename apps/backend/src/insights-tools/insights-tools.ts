import { HttpException } from "@nestjs/common";
import { z } from "zod";
import { MAP_VIEWS } from "../common/map-views.js";
import { STOCK_LOT_VIEWS } from "../stock/dto/stock.dto.js";
import { MAX_LISTING_LIMIT } from "./market-listings.js";
import { REQUEST_PLACES, REQUEST_SIDES, REQUEST_STATUSES } from "./selling-listings.js";
import { SELLER_ORDER_STATUSES } from "../orders/dto/order.dto.js";

/** One read-only insights tool, as listed on the portal's MCP server page and offered to the AI assistant. */
export interface InsightsToolInfo {
  name: string;
  title: string;
  /** The Insights tab the same data appears on. */
  tab: string;
  description: string;
}

export const VIEW_HELP =
  "mine: your saved locations (default). traders: your traders' locations. market: one point per district across the " +
  "market. country: all 25 districts of Sri Lanka.";

/** The tools, shared by the MCP server (/api/mcp) and the in-portal AI assistant. All read-only. */
export const INSIGHTS_TOOLS = [
  {
    name: "get_business_finance",
    title: "Business finance",
    tab: "Business",
    description:
      "How money moves through your stock: what you paid for each lot, what is in stock, used, on the market, sold or " +
      "wasted, market revenue and profit, and what incoming supplies will cost. Sellers and suppliers also get their orders.",
  },
  {
    name: "get_stock_insights",
    title: "Stock insights",
    tab: "Stocks",
    description:
      "How each product's stock behaved: lots, received, in stock, used, discarded, expired, waste % and average shelf life.",
  },
  {
    name: "list_stock_lots",
    title: "Stock lots",
    tab: "Stocks",
    description: "Your stock lots (in stock by default), with quantities, quality, expiry and releases.",
  },
  {
    name: "get_market_insights",
    title: "Market insights",
    tab: "Market",
    description:
      "Market-wide supply and demand per product: needed vs arranged, for sale, coming from producers, price range, " +
      "balance and status (SHORT, COVERED_LATER, COVERED, NO_DEMAND), plus an 8-week outlook.",
  },
  {
    name: "list_market_demands",
    title: "Market demands",
    tab: "Market",
    description:
      "Open demand posts you can see on the market: what buyers (and, for suppliers, sellers) still need per product, " +
      "with quantity still needed, unit, period, next due dates and who posted it. Filter by product.",
  },
  {
    name: "list_market_offers",
    title: "Market offers",
    tab: "Market",
    description:
      "Open produce and stock for sale on the market from other sellers and suppliers: product, quantity available, " +
      "unit price (LKR), when it's available (now or upcoming harvests), location and who's selling. Never your own offers.",
  },
  {
    name: "list_my_orders",
    title: "My orders",
    tab: "Selling",
    description:
      "Orders you have to fill and deliver (accepted selling requests, on the market and off it): product, quantity, " +
      "price (LKR), delivery date, status, who it's for, how much is assigned, in hand or still to source, revenue, " +
      "cost and margin. Open orders first, soonest delivery first, with totals. Filter by status or product.",
  },
  {
    name: "list_my_offers",
    title: "My offers",
    tab: "Selling",
    description:
      "Your own stock and produce on the market: quantity, taken, still available, price (LKR), status, dates, where " +
      "it comes from (a stock lot or a crop) and requests waiting for your reply, with totals. Filter by product.",
  },
  {
    name: "list_my_requests",
    title: "My requests",
    tab: "Selling",
    description:
      "Your requests, selling and buying, on the market and off it with your traders, plus others' requests waiting for " +
      "your reply (on your offers, demands and orders): product, quantity, price (LKR), date, who with and status. " +
      "Ones that need your reply first, with totals. Filter by side, place, status or product.",
  },
  {
    name: "list_my_produce_plans",
    title: "My produce",
    tab: "Selling",
    description:
      "Suppliers only: what you plan to grow, the crop's status, harvest dates, expected and harvested quantity, how " +
      "much buyers already committed to, crops at risk, and their offers on the market. Crops still to harvest first.",
  },
  {
    name: "get_weather",
    title: "Weather",
    tab: "Weather",
    description: "Current conditions and a 10-day forecast for your places (or traders, the market, or the whole country).",
  },
  {
    name: "get_flood_warnings",
    title: "Flood warnings",
    tab: "Weather",
    description: "River flood status and alerts near your places (or traders, the market, or the whole country), from Google Flood Hub.",
  },
] as const satisfies readonly InsightsToolInfo[];

export type InsightsToolName = (typeof INSIGHTS_TOOLS)[number]["name"];

export const isInsightsTool = (name: string): name is InsightsToolName => INSIGHTS_TOOLS.some((t) => t.name === name);

/** Input schemas (zod shapes) per tool; tools without inputs are absent. */
const PRODUCT_FILTER = z.string().trim().min(1).max(60).optional().describe("Only products whose name contains this, e.g. carrot.");
const LIMIT = z.number().int().min(1).max(MAX_LISTING_LIMIT).optional().describe("Most listings to return. Default 50.");

export const TOOL_INPUTS: Partial<Record<InsightsToolName, z.ZodRawShape>> = {
  list_market_demands: { product: PRODUCT_FILTER, limit: LIMIT },
  list_market_offers: {
    availability: z.enum(["now", "upcoming"]).optional().describe("now: on hand to buy today. upcoming: later harvests. Default both."),
    product: PRODUCT_FILTER,
    limit: LIMIT,
  },
  list_my_orders: {
    status: z.enum(SELLER_ORDER_STATUSES).optional().describe("Only orders with this status. Default all."),
    product: PRODUCT_FILTER,
    limit: LIMIT,
  },
  list_my_offers: { product: PRODUCT_FILTER, limit: LIMIT },
  list_my_requests: {
    side: z.enum(REQUEST_SIDES).optional().describe("selling: to sell your stock or produce. buying: to get stock. Default both."),
    place: z.enum(REQUEST_PLACES).optional().describe("market: on the AgriSync market. off_market: with your traders. Default both."),
    status: z.enum(REQUEST_STATUSES).optional().describe("Only requests with this status, e.g. PENDING. Default all."),
    product: PRODUCT_FILTER,
    limit: LIMIT,
  },
  list_my_produce_plans: { product: PRODUCT_FILTER, limit: LIMIT },
  list_stock_lots: { view: z.enum(STOCK_LOT_VIEWS).optional().describe("Which lots to list. Default IN_STOCK.") },
  get_weather: { view: z.enum(MAP_VIEWS).optional().describe(VIEW_HELP) },
  get_flood_warnings: { view: z.enum(MAP_VIEWS).optional().describe(VIEW_HELP) },
};

/** A tool's input as JSON Schema (for function-calling models), or undefined when it takes no input. */
export function toolJsonSchema(name: InsightsToolName): Record<string, unknown> | undefined {
  const shape = TOOL_INPUTS[name];
  if (!shape) return undefined;
  const { $schema: _, ...schema } = z.toJSONSchema(z.object(shape)) as Record<string, unknown>;
  return schema;
}

/** A thrown HttpException's message (e.g. "flood data isn't enabled yet"), or null for anything else. */
export function errorMessage(e: unknown): string | null {
  if (!(e instanceof HttpException)) return null;
  const body = e.getResponse();
  const message = typeof body === "string" ? body : ((body as { message?: unknown }).message ?? e.message);
  return Array.isArray(message) ? message.join(" ") : String(message);
}
