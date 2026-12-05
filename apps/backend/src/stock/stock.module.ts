import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { FeedModule } from "../feed/feed.module.js";
import { OfferSyncModule } from "../offers/offer-sync.module.js";
import { SupplyDemandModule } from "../supply-demand/supply-demand.module.js";
import { SellerStockService } from "./seller-stock.service.js";
import { StockLotsModule } from "./stock-lots.module.js";
import { StockController } from "./stock.controller.js";
import { StockService } from "./stock.service.js";

@Module({
  imports: [AuthModule, StockLotsModule, FeedModule, OfferSyncModule, SupplyDemandModule],
  controllers: [StockController],
  providers: [StockService, SellerStockService],
  exports: [SellerStockService],
})
export class StockModule {}
