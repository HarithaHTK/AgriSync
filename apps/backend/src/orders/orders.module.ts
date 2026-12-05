import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { FeedModule } from "../feed/feed.module.js";
import { OfferSyncModule } from "../offers/offer-sync.module.js";
import { StockLotsModule } from "../stock/stock-lots.module.js";
import { StockModule } from "../stock/stock.module.js";
import { SupplyDemandModule } from "../supply-demand/supply-demand.module.js";
import { OrdersController } from "./orders.controller.js";
import { OrdersService } from "./orders.service.js";

@Module({
  imports: [AuthModule, SupplyDemandModule, FeedModule, OfferSyncModule, StockModule, StockLotsModule],
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
