import { HttpException, Injectable, Logger } from "@nestjs/common";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { MAP_VIEWS } from "../common/map-views.js";
import { FloodsService } from "../floods/floods.service.js";
import type { User } from "../generated/prisma/client.js";
import { MarketService } from "../market/market.service.js";
import { OrdersService } from "../orders/orders.service.js";
import { STOCK_LOT_VIEWS } from "../stock/dto/stock.dto.js";
import { StockService } from "../stock/stock.service.js";
import { WeatherService } from "../weather/weather.service.js";
import type { McpToolInfoDto } from "./dto/mcp.dto.js";

const VIEW_HELP =
  "mine: your saved locations (default). traders: your traders' locations. market: one point per district across the " +
  "market. country: all 25 districts of Sri Lanka.";

/** The tools the MCP server offers, as listed on the portal's MCP server page. All read-only. */
export const MCP_TOOLS: McpToolInfoDto[] = [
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
];

const describe = (name: string) => MCP_TOOLS.find((t) => t.name === name)!;
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

/**
 * Builds an MCP server for one signed-in user. Every tool calls the same service the matching Insights tab uses,
 * with the same user, so an AI tool sees exactly what that user sees in the portal and nothing more.
 */
@Injectable()
export class McpServerFactory {
  private readonly logger = new Logger(McpServerFactory.name);

  constructor(
    private readonly market: MarketService,
    private readonly stock: StockService,
    private readonly orders: OrdersService,
    private readonly weather: WeatherService,
    private readonly floods: FloodsService,
  ) {}

  build(user: User): McpServer {
    const server = new McpServer(
      { name: "agrisync", title: "AgriSync", version: "0.1.0" },
      {
        instructions:
          `AgriSync insights for ${user.firstName} ${user.lastName} (${user.role.toLowerCase()}). Read-only. Quantities ` +
          "are in each product's unit; money is in LKR. Weather and flood tools take a view: " + VIEW_HELP,
      },
    );

    const tool = (name: string, schema: z.ZodRawShape | undefined, run: (args: any) => Promise<unknown>) => {
      const info = describe(name);
      server.registerTool(
        name,
        { title: info.title, description: info.description, inputSchema: schema, annotations: { title: info.title, ...READ_ONLY } },
        async (args: unknown) => this.result(name, () => run(args ?? {})),
      );
    };

    tool("get_business_finance", undefined, async () => {
      const finance = await this.stock.finance(user);
      if (user.role === "BUYER") return { finance };
      return { finance, orders: await this.orders.list(user) };
    });

    tool("get_stock_insights", undefined, async () => ({ products: await this.stock.insights(user) }));

    tool(
      "list_stock_lots",
      { view: z.enum(STOCK_LOT_VIEWS).optional().describe("Which lots to list. Default IN_STOCK.") },
      async ({ view }) => ({ lots: await this.stock.listLots(user, { view }) }),
    );

    tool("get_market_insights", undefined, () => this.market.insights(user));

    const viewSchema = { view: z.enum(MAP_VIEWS).optional().describe(VIEW_HELP) };
    tool("get_weather", viewSchema, ({ view }) => this.weather.forView(user, view ?? "mine"));
    tool("get_flood_warnings", viewSchema, ({ view }) => this.floods.forView(user, view ?? "mine"));

    return server;
  }

  /** Data as JSON text; a service error (e.g. "flood data isn't enabled yet") becomes a tool error the AI can read. */
  private async result(name: string, run: () => Promise<unknown>): Promise<CallToolResult> {
    try {
      const data = await run();
      return { content: [{ type: "text", text: JSON.stringify(data) }] };
    } catch (e) {
      if (e instanceof HttpException) {
        const body = e.getResponse();
        const message = typeof body === "string" ? body : ((body as { message?: unknown }).message ?? e.message);
        return { isError: true, content: [{ type: "text", text: Array.isArray(message) ? message.join(" ") : String(message) }] };
      }
      this.logger.error(`MCP tool ${name} failed`, e instanceof Error ? e.stack : String(e));
      return { isError: true, content: [{ type: "text", text: "Something went wrong reading this from AgriSync. Try again later." }] };
    }
  }
}
