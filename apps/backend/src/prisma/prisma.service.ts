import { Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { PrismaClient } from "../generated/prisma/client.js";
import type { AppConfig } from "../config/configuration.js";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  private static readonly logger = new Logger(PrismaService.name);

  /** We own the pg pool (instead of the adapter creating one) so health checks can report its stats. */
  readonly pool: pg.Pool;

  constructor(config: ConfigService<AppConfig, true>) {
    const pool = new pg.Pool({
      connectionString: config.get("db.url", { infer: true }),
      max: 10,
      connectionTimeoutMillis: 3000,
    });
    // Don't crash the process if an idle client errors (e.g. DB restarted).
    pool.on("error", (err) => PrismaService.logger.error(`idle client error: ${err.message}`));

    super({ adapter: new PrismaPg(pool) });
    this.pool = pool;
  }

  async onModuleDestroy() {
    await this.$disconnect();
    await this.pool.end();
  }
}
