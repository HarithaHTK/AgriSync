import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { FeedModule } from "../feed/feed.module.js";
import { SupplyRequestsController } from "./supply-requests.controller.js";
import { SupplyRequestsService } from "./supply-requests.service.js";

@Module({
  imports: [AuthModule, FeedModule],
  controllers: [SupplyRequestsController],
  providers: [SupplyRequestsService],
  exports: [SupplyRequestsService],
})
export class SupplyRequestsModule {}
