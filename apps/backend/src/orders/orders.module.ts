import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { FeedModule } from "../feed/feed.module.js";
import { OfferSyncModule } from "../offers/offer-sync.module.js";
import { SupplyDemandModule } from "../supply-demand/supply-demand.module.js";
import { OrdersController } from "./orders.controller.js";
import { OrdersService } from "./orders.service.js";

@Module({
  imports: [AuthModule, SupplyDemandModule, FeedModule, OfferSyncModule],
  controllers: [OrdersController],
  providers: [OrdersService],
})
export class OrdersModule {}
