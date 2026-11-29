import { Injectable, Logger, type OnApplicationBootstrap } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { AppConfig } from "../config/configuration.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { hashPassword } from "./password.js";

const DEFAULT_PASSWORD = "Password@123";

/**
 * Ensures the system always has an admin: on startup, if no ADMIN user exists,
 * creates one from ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_FIRST_NAME / ADMIN_LAST_NAME. Never touches an existing admin.
 */
@Injectable()
export class AdminSeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AdminSeedService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  async onApplicationBootstrap() {
    try {
      await this.ensureAdmin();
    } catch (e) {
      // Don't block startup (e.g. DB not up yet); the health check reports DB problems.
      this.logger.error(`Could not ensure default admin: ${(e as Error).message}`);
    }
  }

  private async ensureAdmin() {
    if (await this.prisma.user.count({ where: { role: "ADMIN" } })) return;

    const { email, password, firstName, lastName } = this.config.get("defaultAdmin", { infer: true });
    const passwordHash = await hashPassword(password);
    // If a regular account already uses this email, promote it rather than failing.
    await this.prisma.user.upsert({
      where: { email },
      create: { email, firstName, lastName, passwordHash, role: "ADMIN" },
      update: { role: "ADMIN" },
    });
    this.logger.log(`Created default admin user ${email}`);
    if (password === DEFAULT_PASSWORD) {
      this.logger.warn("Default admin uses the built-in password. Set ADMIN_PASSWORD in .env before deploying.");
    }
  }
}
