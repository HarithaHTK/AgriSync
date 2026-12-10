import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AdminModule } from "./admin/admin.module.js";
import { AiSettingsModule } from "./ai-settings/ai-settings.module.js";
import { AssistantModule } from "./assistant/assistant.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { ConsumptionModule } from "./consumption/consumption.module.js";
import { configuration } from "./config/configuration.js";
import { FeedModule } from "./feed/feed.module.js";
import { FloodsModule } from "./floods/floods.module.js";
import { HealthModule } from "./health/health.module.js";
import { HomeModule } from "./home/home.module.js";
import { LocationsModule } from "./locations/locations.module.js";
import { MarketModule } from "./market/market.module.js";
import { McpModule } from "./mcp/mcp.module.js";
import { NotificationsModule } from "./notifications/notifications.module.js";
import { OffersModule } from "./offers/offers.module.js";
import { FarmLandsModule } from "./farm-lands/farm-lands.module.js";
import { OrdersModule } from "./orders/orders.module.js";
import { PricesModule } from "./prices/prices.module.js";
import { ProducePlansModule } from "./produce-plans/produce-plans.module.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { StockModule } from "./stock/stock.module.js";
import { ProductsModule } from "./products/products.module.js";
import { TradersModule } from "./traders/traders.module.js";
import { TradeRequestsModule } from "./trade-requests/trade-requests.module.js";
import { SupplyRequestsModule } from "./supply-requests/supply-requests.module.js";
import { SupplyDemandModule } from "./supply-demand/supply-demand.module.js";
import { WeatherModule } from "./weather/weather.module.js";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      // Repo-root .env (scripts run from apps/backend). Real env vars take precedence.
      envFilePath: "../../.env",
      load: [configuration],
    }),
    PrismaModule,
    HealthModule,
    AuthModule,
    AiSettingsModule,
    AdminModule,
    LocationsModule,
    ConsumptionModule,
    ProductsModule,
    TradersModule,
    TradeRequestsModule,
    PricesModule,
    ProducePlansModule,
    SupplyDemandModule,
    FeedModule,
    MarketModule,
    SupplyRequestsModule,
    OrdersModule,
    OffersModule,
    FarmLandsModule,
    StockModule,
    WeatherModule,
    FloodsModule,
    McpModule,
    AssistantModule,
    HomeModule,
    NotificationsModule,
  ],
})
export class AppModule {}
