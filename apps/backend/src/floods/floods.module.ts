import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { LocationsModule } from "../locations/locations.module.js";
import { FloodsController } from "./floods.controller.js";
import { FloodsService } from "./floods.service.js";

@Module({
  imports: [AuthModule, LocationsModule],
  controllers: [FloodsController],
  providers: [FloodsService],
  exports: [FloodsService],
})
export class FloodsModule {}
