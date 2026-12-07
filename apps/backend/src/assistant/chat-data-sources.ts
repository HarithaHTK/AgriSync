import type { User } from "../generated/prisma/client.js";
import type { InsightsToolName } from "../insights-tools/insights-tools.js";

/** A portal tab whose data an AI chat may read, and the insights (MCP) tools that read it. Each tool is in one tab. */
export interface ChatDataSource {
  key: string;
  label: string;
  description: string;
  tools: InsightsToolName[];
  /** Only these roles have the tab. Missing: every trading role. */
  roles?: User["role"][];
}

/** The tabs an AI chat can be allowed to read, in menu order. Users turn them off per chat in the chat's settings. */
export const CHAT_DATA_SOURCES: ChatDataSource[] = [
  {
    key: "market",
    label: "Market",
    description: "Market-wide supply and demand, open demand posts and offers for sale.",
    tools: ["get_market_insights", "list_market_demands", "list_market_offers"],
  },
  { key: "business", label: "Business", description: "Your stock costs, revenue, profit and what's still to pay.", tools: ["get_business_finance"] },
  { key: "stocks", label: "Stocks", description: "Your stock lots, waste and shelf life.", tools: ["get_stock_insights", "list_stock_lots"] },
  { key: "weather", label: "Weather", description: "Weather and flood warnings at your places.", tools: ["get_weather", "get_flood_warnings"] },
  { key: "produce", label: "Produce", description: "Your produce plans: crops, harvests and what's sold ahead.", tools: ["list_my_produce_plans"], roles: ["SUPPLIER"] },
  { key: "offers", label: "My stocks on the market", description: "Your own stock and produce for sale, and requests on them.", tools: ["list_my_offers"] },
  { key: "orders", label: "Orders", description: "Your orders to fill and deliver, with margins.", tools: ["list_my_orders"] },
  { key: "requests", label: "My requests", description: "Your buying and selling requests, and those waiting for your reply.", tools: ["list_my_requests"] },
];

export const CHAT_DATA_SOURCE_KEYS = CHAT_DATA_SOURCES.map((s) => s.key);

/** The tabs a role can allow: none for admins, who have no trading data. */
export const sourcesFor = (role: User["role"]): ChatDataSource[] =>
  role === "ADMIN" ? [] : CHAT_DATA_SOURCES.filter((s) => !s.roles || s.roles.includes(role));

/** The tools a chat may call: those of the role's tabs that aren't turned off. */
export const allowedTools = (role: User["role"], disabled: readonly string[]): InsightsToolName[] =>
  sourcesFor(role).filter((s) => !disabled.includes(s.key)).flatMap((s) => s.tools);
