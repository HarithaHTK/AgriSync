import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { AdminController, AdminDashboardController, AdminPlaceholdersController } from "./admin.controller.js";
import { AdminService } from "./admin.service.js";
import { DashboardService } from "./dashboard.service.js";
import { InvitesController } from "./invites.controller.js";
import { PlaceholdersService } from "./placeholders.service.js";

@Module({
  imports: [AuthModule],
  controllers: [AdminController, AdminDashboardController, AdminPlaceholdersController, InvitesController],
  providers: [AdminService, DashboardService, PlaceholdersService],
})
export class AdminModule {}
