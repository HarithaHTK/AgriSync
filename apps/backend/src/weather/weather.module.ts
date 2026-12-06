import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { LocationsModule } from "../locations/locations.module.js";
import { WeatherController } from "./weather.controller.js";
import { WeatherService } from "./weather.service.js";

@Module({
  imports: [AuthModule, LocationsModule],
  controllers: [WeatherController],
  providers: [WeatherService],
  exports: [WeatherService],
})
export class WeatherModule {}
