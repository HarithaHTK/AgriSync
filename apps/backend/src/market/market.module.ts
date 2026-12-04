import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { MarketController } from "./market.controller.js";
import { MarketService } from "./market.service.js";

@Module({
  imports: [AuthModule],
  controllers: [MarketController],
  providers: [MarketService],
})
export class MarketModule {}
