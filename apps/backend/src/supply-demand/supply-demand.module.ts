import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { DemandsController } from "./demands.controller.js";
import { SuppliesController } from "./supplies.controller.js";
import { SupplyDemandService } from "./supply-demand.service.js";

@Module({
  imports: [AuthModule],
  controllers: [DemandsController, SuppliesController],
  providers: [SupplyDemandService],
})
export class SupplyDemandModule {}
