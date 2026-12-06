import { type INestApplication, ValidationPipe } from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import { ConcurrencyFilter } from "./common/concurrency.filter.js";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { ConfigService } from "@nestjs/config";
import type { AppConfig } from "./config/configuration.js";
import { setupSwagger } from "./swagger.js";

export const API_PREFIX = "api";

/** App-wide wiring shared by main.ts and the OpenAPI export script, so both see the same routes. */
export function configureApp(app: INestApplication) {
  const config = app.get<ConfigService<AppConfig, true>>(ConfigService);

  app.setGlobalPrefix(API_PREFIX);
  // CSV imports send up to 1 MB of text as JSON; the default limit is 100 KB.
  (app as NestExpressApplication).useBodyParser("json", { limit: "2mb" });
  // Validates request bodies against DTO class-validator rules; unknown fields are rejected.
  // stopAtFirstError: one message per field, so forms can show them directly.
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, stopAtFirstError: true }));
  // A deadlock between two users' transactions becomes a 409 "try again", not a 500.
  app.useGlobalFilters(new ConcurrencyFilter(app.get(HttpAdapterHost).httpAdapter));
  app.enableCors({ origin: config.get("portalUrl", { infer: true }), credentials: true });
  app.enableShutdownHooks(); // closes the Prisma client + pg pool on SIGINT/SIGTERM
  setupSwagger(app);
}
