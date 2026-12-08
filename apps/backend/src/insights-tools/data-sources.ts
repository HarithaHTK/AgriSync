import type { User } from "../generated/prisma/client.js";
import type { InsightsToolName } from "./insights-tools.js";

/** A portal tab whose data an AI may read, and the insights (MCP) tools that read it. Each tool is in one tab. */
export interface DataSource {
  key: string;
  label: string;
  description: string;
  tools: InsightsToolName[];
  /** Only these roles have the tab. Missing: every trading role. */
  roles?: User["role"][];
}

/**
 * The data tabs an AI can be allowed to read, in menu order. Users turn them off for every AI on the MCP server page
 * (User.aiDisabledSources, enforced in InsightsToolsService.run) and, below that, per AI chat in the chat's settings.
 */
export const DATA_SOURCES: DataSource[] = [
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

export const DATA_SOURCE_KEYS = DATA_SOURCES.map((s) => s.key);

/** The tabs a role can allow: none for admins, who have no trading data. */
export const sourcesFor = (role: User["role"]): DataSource[] =>
  role === "ADMIN" ? [] : DATA_SOURCES.filter((s) => !s.roles || s.roles.includes(role));

/** The tools a chat may call: those of the role's tabs that aren't turned off. */
/** The tools a chat may call given only its own settings (the account-wide setting is applied on top, see below). */
export const allowedTools = (role: User["role"], disabled: readonly string[]): InsightsToolName[] =>
  sourcesFor(role).filter((s) => !disabled.includes(s.key)).flatMap((s) => s.tools);

/** The tab a tool belongs to. */
export const sourceOf = (tool: string): DataSource | undefined => DATA_SOURCES.find((s) => (s.tools as string[]).includes(tool));

/** The tabs the user turned off for every AI on the MCP server page (only those their role has). */
export const accountOff = (user: Pick<User, "role" | "aiDisabledSources">): DataSource[] =>
  sourcesFor(user.role).filter((s) => user.aiDisabledSources.includes(s.key));

/** Whether the user turned off, for every AI, the tab this tool reads. */
export const isToolBlocked = (user: Pick<User, "aiDisabledSources">, tool: string): boolean => {
  const source = sourceOf(tool);
  return source !== undefined && user.aiDisabledSources.includes(source.key);
};
