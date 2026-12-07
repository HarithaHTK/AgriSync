import { Module } from "@nestjs/common";
import { FeedModule } from "../feed/feed.module.js";
import { FloodsModule } from "../floods/floods.module.js";
import { MarketModule } from "../market/market.module.js";
import { OffersModule } from "../offers/offers.module.js";
import { OrdersModule } from "../orders/orders.module.js";
import { ProducePlansModule } from "../produce-plans/produce-plans.module.js";
import { StockModule } from "../stock/stock.module.js";
import { SupplyRequestsModule } from "../supply-requests/supply-requests.module.js";
import { TradeRequestsModule } from "../trade-requests/trade-requests.module.js";
import { WeatherModule } from "../weather/weather.module.js";
import { InsightsToolsService } from "./insights-tools.service.js";

/** Read-only insights and selling tools for AI: used by the MCP server and the in-portal assistant. */
@Module({
  imports: [MarketModule, StockModule, OrdersModule, WeatherModule, FloodsModule, FeedModule, OffersModule, SupplyRequestsModule, TradeRequestsModule, ProducePlansModule],
  providers: [InsightsToolsService],
  exports: [InsightsToolsService],
})
export class InsightsToolsModule {}
