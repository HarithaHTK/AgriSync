import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AdminModule } from "./admin/admin.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { ConsumptionModule } from "./consumption/consumption.module.js";
import { configuration } from "./config/configuration.js";
import { FeedModule } from "./feed/feed.module.js";
import { HealthModule } from "./health/health.module.js";
import { HistoryModule } from "./history/history.module.js";
import { OffersModule } from "./offers/offers.module.js";
import { OrdersModule } from "./orders/orders.module.js";
import { PricesModule } from "./prices/prices.module.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { ProductsModule } from "./products/products.module.js";
import { TradersModule } from "./traders/traders.module.js";
import { SupplyRequestsModule } from "./supply-requests/supply-requests.module.js";
import { SupplyDemandModule } from "./supply-demand/supply-demand.module.js";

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
    AdminModule,
    ConsumptionModule,
    ProductsModule,
    PricesModule,
    SupplyDemandModule,
    FeedModule,
    SupplyRequestsModule,
    HistoryModule,
    OrdersModule,
    TradersModule,
    OffersModule,
  ],
})
export class AppModule {}
