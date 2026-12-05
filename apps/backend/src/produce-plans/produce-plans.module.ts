import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { OfferSyncModule } from "../offers/offer-sync.module.js";
import { StockLotsModule } from "../stock/stock-lots.module.js";
import { ProducePlansController } from "./produce-plans.controller.js";
import { ProducePlansService } from "./produce-plans.service.js";

/** Suppliers' produce plans. Exported so receiving under My stocks → Incoming can harvest a plan. */
@Module({
  imports: [AuthModule, StockLotsModule, OfferSyncModule],
  controllers: [ProducePlansController],
  providers: [ProducePlansService],
  exports: [ProducePlansService],
})
export class ProducePlansModule {}
