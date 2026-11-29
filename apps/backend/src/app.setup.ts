import type { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { AppConfig } from "./config/configuration.js";
import { setupSwagger } from "./swagger.js";

export const API_PREFIX = "api";

/** App-wide wiring shared by main.ts and the OpenAPI export script, so both see the same routes. */
export function configureApp(app: INestApplication) {
  const config = app.get<ConfigService<AppConfig, true>>(ConfigService);

  app.setGlobalPrefix(API_PREFIX);
  app.enableCors({ origin: config.get("portalUrl", { infer: true }) });
  app.enableShutdownHooks(); // closes the Prisma client + pg pool on SIGINT/SIGTERM
  setupSwagger(app);
}
