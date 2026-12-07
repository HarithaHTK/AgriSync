import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { FeedModule } from "../feed/feed.module.js";
import { OfferSyncModule } from "../offers/offer-sync.module.js";
import { OrdersModule } from "../orders/orders.module.js";
import { SupplyDemandModule } from "../supply-demand/supply-demand.module.js";
import { TradeRequestsController } from "./trade-requests.controller.js";
import { TradeRequestsService } from "./trade-requests.service.js";

@Module({
  imports: [AuthModule, OrdersModule, FeedModule, OfferSyncModule, SupplyDemandModule],
  controllers: [TradeRequestsController],
  providers: [TradeRequestsService],
  exports: [TradeRequestsService],
})
export class TradeRequestsModule {}
