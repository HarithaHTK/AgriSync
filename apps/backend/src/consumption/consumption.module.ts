import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { ConsumptionController } from "./consumption.controller.js";
import { ConsumptionService } from "./consumption.service.js";

@Module({
  imports: [AuthModule],
  controllers: [ConsumptionController],
  providers: [ConsumptionService],
})
export class ConsumptionModule {}
