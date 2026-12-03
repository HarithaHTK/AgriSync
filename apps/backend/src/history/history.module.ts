import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { OrdersImportController, RequestsImportController } from "./history.controller.js";
import { HistoryService } from "./history.service.js";

/** Uploads of past orders and requests (see HistoryService). */
@Module({
  imports: [AuthModule],
  controllers: [OrdersImportController, RequestsImportController],
  providers: [HistoryService],
})
export class HistoryModule {}
