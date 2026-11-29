import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { PricesModule } from "../prices/prices.module.js";
import { ConsumptionController } from "./consumption.controller.js";
import { ConsumptionService } from "./consumption.service.js";

@Module({
  imports: [AuthModule, PricesModule],
  controllers: [ConsumptionController],
  providers: [ConsumptionService],
})
export class ConsumptionModule {}
