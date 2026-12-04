import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { StockLotsModule } from "./stock-lots.module.js";
import { StockController } from "./stock.controller.js";
import { StockService } from "./stock.service.js";

@Module({
  imports: [AuthModule, StockLotsModule],
  controllers: [StockController],
  providers: [StockService],
})
export class StockModule {}
