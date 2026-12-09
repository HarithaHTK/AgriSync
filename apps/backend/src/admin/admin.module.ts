import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { AdminController } from "./admin.controller.js";
import { AdminService } from "./admin.service.js";
import { InvitesController } from "./invites.controller.js";

@Module({
  imports: [AuthModule],
  controllers: [AdminController, InvitesController],
  providers: [AdminService],
})
export class AdminModule {}
