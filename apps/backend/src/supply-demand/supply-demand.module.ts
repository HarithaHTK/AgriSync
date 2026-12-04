import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { FeedModule } from "../feed/feed.module.js";
import { OfferSyncModule } from "../offers/offer-sync.module.js";
import { PricesModule } from "../prices/prices.module.js";
import { StockLotsModule } from "../stock/stock-lots.module.js";
import { DemandsController } from "./demands.controller.js";
import { SuppliesController } from "./supplies.controller.js";
import { SupplyDemandService } from "./supply-demand.service.js";

@Module({
  imports: [AuthModule, PricesModule, FeedModule, OfferSyncModule, StockLotsModule],
  controllers: [DemandsController, SuppliesController],
  providers: [SupplyDemandService],
  exports: [SupplyDemandService],
})
export class SupplyDemandModule {}
