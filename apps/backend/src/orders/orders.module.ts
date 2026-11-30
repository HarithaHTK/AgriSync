import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { SupplyDemandModule } from "../supply-demand/supply-demand.module.js";
import { OrdersController } from "./orders.controller.js";
import { OrdersService } from "./orders.service.js";

@Module({
  imports: [AuthModule, SupplyDemandModule],
  controllers: [OrdersController],
  providers: [OrdersService],
})
export class OrdersModule {}
