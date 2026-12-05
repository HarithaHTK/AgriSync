import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { TradersController } from "./traders.controller.js";
import { TradersService } from "./traders.service.js";

@Module({
  imports: [AuthModule],
  controllers: [TradersController],
  providers: [TradersService],
})
export class TradersModule {}
