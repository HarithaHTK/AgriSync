import { Module } from "@nestjs/common";
import { AdminSeedService } from "./admin-seed.service.js";
import { AuthController } from "./auth.controller.js";
import { AuthGuard } from "./auth.guard.js";
import { AuthService } from "./auth.service.js";
import { InvitesService } from "./invites.service.js";

@Module({
  controllers: [AuthController],
  providers: [AuthService, AuthGuard, AdminSeedService, InvitesService],
  exports: [AuthService, AuthGuard, InvitesService],
})
export class AuthModule {}
