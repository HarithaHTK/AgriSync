import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { OffersModule } from "../offers/offers.module.js";
import { ProducePlansModule } from "../produce-plans/produce-plans.module.js";
import { FarmLandsController, LandRequestsController } from "./farm-lands.controller.js";
import { FarmLandsService } from "./farm-lands.service.js";

/** Land for crops: farmers list empty land; accepting a request for it plans the crop with a pre-harvest deal. */
@Module({
  imports: [AuthModule, OffersModule, ProducePlansModule],
  controllers: [FarmLandsController, LandRequestsController],
  providers: [FarmLandsService],
})
export class FarmLandsModule {}
