import { ForbiddenException, Injectable, Logger } from "@nestjs/common";
import { z } from "zod";
import { FeedService } from "../feed/feed.service.js";
import { FloodsService } from "../floods/floods.service.js";
import type { User } from "../generated/prisma/client.js";
import { MarketService } from "../market/market.service.js";
import { OffersService } from "../offers/offers.service.js";
import { OrdersService } from "../orders/orders.service.js";
import { ProducePlansService } from "../produce-plans/produce-plans.service.js";
import { StockService } from "../stock/stock.service.js";
import { SupplyRequestsService } from "../supply-requests/supply-requests.service.js";
import { TradeRequestsService } from "../trade-requests/trade-requests.service.js";
import { WeatherService } from "../weather/weather.service.js";
import { isToolBlocked, sourceOf } from "./data-sources.js";
import { demandListing, offerListing } from "./market-listings.js";
import { myOfferListing, orderListing, planListing, requestListing } from "./selling-listings.js";
import { errorMessage, isInsightsTool, TOOL_INPUTS, type InsightsToolName } from "./insights-tools.js";

/** Why a tool didn't run: the user turned its tab off for every AI. */
export const blockedMessage = (tool: string) =>
  `The user turned off AI access to their ${sourceOf(tool)?.label ?? "this"} data in the MCP server settings. ` +
  "Only they can turn it back on there.";

/** What a tool call returns: its data, or an error message the AI can read and pass on. */
export type ToolOutcome = { ok: true; data: unknown } | { ok: false; error: string };

/**
 * Runs the read-only insights tools (see insights-tools.ts) for the MCP server and the in-portal AI assistant. Every
 * tool calls the same service the matching Insights tab uses, with the same user, so an AI sees exactly what that user
 * sees in the portal and nothing more. A tool whose tab the user turned off for every AI (MCP server page) never runs.
 */
@Injectable()
export class InsightsToolsService {
  private readonly logger = new Logger(InsightsToolsService.name);

  constructor(
    private readonly market: MarketService,
    private readonly stock: StockService,
    private readonly orders: OrdersService,
    private readonly weather: WeatherService,
    private readonly floods: FloodsService,
    private readonly feed: FeedService,
    private readonly offers: OffersService,
    private readonly supplyRequests: SupplyRequestsService,
    private readonly tradeRequests: TradeRequestsService,
    private readonly plans: ProducePlansService,
  ) {}

  /** Runs one tool for a user. Unknown tools, bad input and service errors come back as { ok: false }. */
  async run(user: User, name: string, args: unknown = {}): Promise<ToolOutcome> {
    if (!isInsightsTool(name)) return { ok: false, error: `Unknown tool ${name}.` };
    // The account-wide switch: one place for the MCP server, the assistant, AI chat and briefs alike.
    if (isToolBlocked(user, name)) return { ok: false, error: blockedMessage(name) };
    const shape = TOOL_INPUTS[name];
    let input: Record<string, any> = {};
    if (shape) {
      const parsed = z.object(shape).safeParse(args ?? {});
      if (!parsed.success) return { ok: false, error: `Invalid input for ${name}: ${z.prettifyError(parsed.error)}` };
      input = parsed.data;
    }
    try {
      return { ok: true, data: await this.execute(user, name, input) };
    } catch (e) {
      const message = errorMessage(e);
      if (message) return { ok: false, error: message };
      this.logger.error(`Insights tool ${name} failed`, e instanceof Error ? e.stack : String(e));
      return { ok: false, error: "Something went wrong reading this from AgriSync. Try again later." };
    }
  }

  private async execute(user: User, name: InsightsToolName, args: Record<string, any>): Promise<unknown> {
    switch (name) {
      case "get_business_finance": {
        const finance = await this.stock.finance(user);
        if (user.role === "BUYER") return { finance };
        return { finance, orders: await this.orders.list(user) };
      }
      case "get_stock_insights":
        return { products: await this.stock.insights(user) };
      case "list_stock_lots":
        return { lots: await this.stock.listLots(user, { view: args.view }) };
      case "get_market_insights":
        return this.market.insights(user);
      case "list_market_demands":
        return demandListing(await this.feed.listFeed(user, { status: "OPEN" }), args.product, args.limit);
      case "list_market_offers":
        return offerListing(await this.offers.listMarket(user, { status: "OPEN", availability: args.availability }), args.product, args.limit);
      case "list_my_orders":
        return orderListing(await this.orders.list(user), args.status, args.product, args.limit);
      case "list_my_offers":
        return myOfferListing(await this.offers.listMine(user), args.product, args.limit);
      case "list_my_requests": {
        const [supplySent, supplyReceived, offerSent, offerReceived, trades] = await Promise.all([
          this.supplyRequests.listMine(user),
          this.supplyRequests.listForBuyer(user),
          this.offers.listSent(user),
          this.offers.listReceived(user),
          this.tradeRequests.list(user, {}),
        ]);
        return requestListing({ supplySent, supplyReceived, offerSent, offerReceived, trades }, args);
      }
      case "list_my_produce_plans":
        if (user.role !== "SUPPLIER") throw new ForbiddenException("Produce plans are for suppliers (producers and growers) only.");
        return planListing(await this.plans.list(user), args.product, args.limit);
      case "get_weather":
        return this.weather.forView(user, args.view ?? "mine");
      case "get_flood_warnings":
        return this.floods.forView(user, args.view ?? "mine");
    }
  }
}
