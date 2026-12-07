import type { InsightsToolName } from "../insights-tools/insights-tools.js";

/** What the assistant knows about the portal page the user has open. */
export interface PageContext {
  /** Short name of the page, e.g. "Market insights". */
  title: string;
  /** What the page shows and what the user can do there. */
  description: string;
  /** Tools whose data matches the page, tried first for "what am I looking at" questions. */
  tools: InsightsToolName[];
  /** Ids in the path, e.g. { orderId } on an order's page. */
  params: Record<string, string>;
}

type Page = Omit<PageContext, "params"> & { pattern: RegExp; param?: string };

/** Portal roots: buyer (/dashboard), seller, supplier and admin. */
const ROOTS = ["dashboard", "seller", "supplier", "admin"] as const;

/** Pages under each portal root, matched against the rest of the path ("" is the root itself). */
const PAGES: Page[] = [
  {
    pattern: /^$/,
    title: "Dashboard",
    description:
      "The home dashboard: a daily brief, then charts for business finance (money in stock, revenue, profit), stocks " +
      "(lots, waste, shelf life) and the market (supply vs demand per product). Suppliers see the market first, then " +
      "their produce (crops growing, sold ahead, harvest outlook), then business and stocks. The daily brief also covers " +
      "the weather and flood warnings at the user's saved places.",
    tools: ["get_business_finance", "get_stock_insights", "get_market_insights", "list_my_produce_plans", "get_weather", "get_flood_warnings"],
  },
  {
    pattern: /^insights\/business$/,
    title: "Business insights",
    description: "How money moves through the user's stock: cost of lots, in stock, used, on the market, sold or wasted, revenue and profit. An AI brief at the top sums it up.",
    tools: ["get_business_finance"],
  },
  {
    pattern: /^insights\/stocks$/,
    title: "Stock insights",
    description: "Per-product stock behaviour: lots received, in stock, used, discarded, expired, waste % and shelf life. An AI brief at the top sums it up.",
    tools: ["get_stock_insights", "list_stock_lots"],
  },
  {
    pattern: /^insights\/market$/,
    title: "Market insights",
    description: "Market-wide supply and demand per product, price ranges, status (short / covered) and an 8-week outlook. An AI brief at the top sums it up.",
    tools: ["get_market_insights"],
  },
  {
    pattern: /^insights\/produce$/,
    title: "Produce insights",
    description:
      "Suppliers only: their produce plans at a glance: per product what's growing, sold ahead (committed), " +
      "uncommitted, on the market, harvested and the yield, failed or at risk, plans per status, and an 8-week harvest " +
      "outlook. An AI brief at the top sums it up.",
    tools: ["list_my_produce_plans", "get_weather", "get_flood_warnings"],
  },
  {
    pattern: /^insights\/weather$/,
    title: "Weather insights",
    description: "A map of the user's places (or traders, the market, the whole country) with current weather, a 10-day forecast and flood warnings. An AI brief at the top sums it up.",
    tools: ["get_weather", "get_flood_warnings"],
  },
  {
    pattern: /^(market|feed)$/,
    title: "Market",
    description:
      "The marketplace, in tabs: what buyers (and sellers) need, the stock and produce others are selling, and every " +
      "product's demand vs supply. A market brief at the top sums it up. The user can request offers or offer to fill demands.",
    tools: ["list_market_demands", "list_market_offers", "get_market_insights"],
  },
  {
    pattern: /^produce$/,
    title: "My stocks",
    description:
      "The user's stock lots: quantities, quality, expiry, supply on its way, waste, and the stock they have on the market. " +
      "An AI brief at the top sums it up.",
    tools: ["list_stock_lots", "get_stock_insights", "list_my_offers"],
  },
  {
    pattern: /^my-produce$/,
    title: "My produce",
    description:
      "What the supplier grows or produces and plans to harvest, offered to buyers ahead of time, and how much buyers " +
      "already committed to. An AI brief at the top sums it up.",
    tools: ["list_my_produce_plans", "list_my_offers", "get_market_insights"],
  },
  {
    pattern: /^orders\/([^/]+)$/,
    param: "orderId",
    title: "Order details",
    description: "One order: its items, quantities, prices, delivery terms and status, with actions to move it along.",
    tools: ["list_my_orders", "get_business_finance"],
  },
  {
    pattern: /^orders$/,
    title: "Orders",
    description:
      "Orders the user has to fill and deliver (accepted selling requests, on the market and off it): status, delivery " +
      "dates, what's assigned or still to source, and margin. An AI brief at the top sums it up.",
    tools: ["list_my_orders", "get_business_finance"],
  },
  {
    pattern: /^requests$/,
    title: "My requests",
    description:
      "The user's requests, selling and buying, on the market and off it with their traders, and their responses; " +
      "others' requests waiting for the user's reply too. An AI brief at the top sums it up.",
    tools: ["list_my_requests"],
  },
  {
    pattern: /^supply-demand$/,
    title: "Supply & demand",
    description: "The user's own planned supply and demand per product and week.",
    tools: ["get_market_insights"],
  },
  {
    pattern: /^consumption$/,
    title: "Consumption",
    description: "Daily, weekly and monthly consumption records per product, entered by the user or calculated.",
    tools: ["get_stock_insights"],
  },
  { pattern: /^suppliers$/, title: "Suppliers", description: "The suppliers the user buys from.", tools: [] },
  { pattern: /^traders$/, title: "Traders", description: "The traders the user works with, and their locations.", tools: [] },
  { pattern: /^prices$/, title: "Prices", description: "Product prices the user records and tracks over time.", tools: ["get_market_insights"] },
  { pattern: /^products$/, title: "Products", description: "The product catalogue: names, units and categories.", tools: [] },
  { pattern: /^locations$/, title: "Locations", description: "The user's saved places on a map (used for weather and flood warnings).", tools: ["get_weather"] },
  { pattern: /^profile$/, title: "Profile", description: "The user's own profile and password.", tools: [] },
  {
    pattern: /^mcp$/,
    title: "MCP server",
    description: "Connect the user's own AI tool (Claude, ChatGPT, etc.) to their AgriSync insights with a personal token or OAuth.",
    tools: [],
  },
  { pattern: /^health$/, title: "System health", description: "Admin view of service status (database, portal, Google APIs).", tools: [] },
];

const ADMIN_HOME: Omit<PageContext, "params"> = {
  title: "Users",
  description: "Admin list of user accounts.",
  tools: [],
};

/** Works out the page from a portal path such as "/seller/orders/abc?x=1". Unknown paths give null. */
export function pageContext(path: string | undefined | null): PageContext | null {
  if (!path) return null;
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, "");
  const [, root, ...rest] = clean.split("/");
  if (!ROOTS.includes(root as (typeof ROOTS)[number])) return null;
  const sub = rest.join("/");
  if (root === "admin" && sub === "") return { ...ADMIN_HOME, params: {} };
  for (const page of PAGES) {
    const m = page.pattern.exec(sub);
    if (!m) continue;
    const { pattern: _, param, ...ctx } = page;
    return { ...ctx, params: param && m[1] ? { [param]: m[1] } : {} };
  }
  return null;
}
