import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { TraderInvitesController, TradersController } from "./traders.controller.js";
import { TradersService } from "./traders.service.js";

@Module({
  imports: [AuthModule],
  controllers: [TradersController, TraderInvitesController],
  providers: [TradersService],
  exports: [TradersService],
})
export class TradersModule {}
