import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { FeedModule } from "../feed/feed.module.js";
import { OfferSyncModule } from "../offers/offer-sync.module.js";
import { OrdersModule } from "../orders/orders.module.js";
import { TradeRequestsController } from "./trade-requests.controller.js";
import { TradeRequestsService } from "./trade-requests.service.js";

@Module({
  imports: [AuthModule, OrdersModule, FeedModule, OfferSyncModule],
  controllers: [TradeRequestsController],
  providers: [TradeRequestsService],
})
export class TradeRequestsModule {}
