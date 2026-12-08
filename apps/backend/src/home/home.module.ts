import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { FloodsModule } from "../floods/floods.module.js";
import { LocationsModule } from "../locations/locations.module.js";
import { MarketModule } from "../market/market.module.js";
import { OffersModule } from "../offers/offers.module.js";
import { OrdersModule } from "../orders/orders.module.js";
import { ProducePlansModule } from "../produce-plans/produce-plans.module.js";
import { StockModule } from "../stock/stock.module.js";
import { SupplyRequestsModule } from "../supply-requests/supply-requests.module.js";
import { WeatherModule } from "../weather/weather.module.js";
import { HomeController } from "./home.controller.js";
import { HomeService } from "./home.service.js";

@Module({
  imports: [
    AuthModule, OrdersModule, OffersModule, SupplyRequestsModule, StockModule, ProducePlansModule, MarketModule, LocationsModule,
    WeatherModule, FloodsModule,
  ],
  controllers: [HomeController],
  providers: [HomeService],
})
export class HomeModule {}
