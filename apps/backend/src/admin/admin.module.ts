import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { AdminController, AdminDashboardController } from "./admin.controller.js";
import { AdminService } from "./admin.service.js";
import { DashboardService } from "./dashboard.service.js";
import { InvitesController } from "./invites.controller.js";

@Module({
  imports: [AuthModule],
  controllers: [AdminController, AdminDashboardController, InvitesController],
  providers: [AdminService, DashboardService],
})
export class AdminModule {}
