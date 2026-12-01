import { Module } from "@nestjs/common";
import { OfferSyncService } from "./offer-sync.service.js";

@Module({
  providers: [OfferSyncService],
  exports: [OfferSyncService],
})
export class OfferSyncModule {}
