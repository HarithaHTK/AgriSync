import { Module } from "@nestjs/common";
import { StockLotsService } from "./stock-lots.service.js";

/** Lot lifecycle only (no controllers), so supply & demand can use it without a circular import. */
@Module({
  providers: [StockLotsService],
  exports: [StockLotsService],
})
export class StockLotsModule {}
