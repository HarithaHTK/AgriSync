import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { SupplierInvitesController, SuppliersController } from "./suppliers.controller.js";
import { SuppliersService } from "./suppliers.service.js";

@Module({
  imports: [AuthModule],
  controllers: [SuppliersController, SupplierInvitesController],
  providers: [SuppliersService],
})
export class SuppliersModule {}
