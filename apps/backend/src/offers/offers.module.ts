import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { StockLotsModule } from "../stock/stock-lots.module.js";
import { SupplyDemandModule } from "../supply-demand/supply-demand.module.js";
import { SupplyRequestsModule } from "../supply-requests/supply-requests.module.js";
import { OfferSyncModule } from "./offer-sync.module.js";
import { OfferRequestsController, OffersController } from "./offers.controller.js";
import { OffersService } from "./offers.service.js";

@Module({
  imports: [AuthModule, SupplyRequestsModule, OfferSyncModule, StockLotsModule, SupplyDemandModule],
  controllers: [OffersController, OfferRequestsController],
  providers: [OffersService],
  exports: [OffersService],
})
export class OffersModule {}
