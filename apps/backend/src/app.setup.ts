import { type INestApplication, RequestMethod, ValidationPipe } from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import { ConcurrencyFilter } from "./common/concurrency.filter.js";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { ConfigService } from "@nestjs/config";
import type { AppConfig } from "./config/configuration.js";
import { setupSwagger } from "./swagger.js";

export const API_PREFIX = "api";

/** OAuth discovery documents for the MCP server live at the origin root, not under /api (RFC 8414, RFC 9728). */
const WELL_KNOWN = [
  ".well-known/oauth-protected-resource",
  ".well-known/oauth-protected-resource/api/mcp",
  ".well-known/oauth-authorization-server",
].map((path) => ({ path, method: RequestMethod.GET }));

/**
 * Routes AI tools call from anywhere with a Bearer token or no credentials at all (MCP endpoint, OAuth token,
 * registration, revocation, discovery). They allow any origin, without cookies. Everything else, including the
 * cookie-authenticated OAuth consent endpoints, is only open to the portal.
 */
const PUBLIC_PATH = /^\/(api\/mcp|api\/oauth\/(token|register|revoke)|\.well-known\/oauth-[a-z-]+(\/api\/mcp)?)\/?(\?|$)/;

/** App-wide wiring shared by main.ts and the OpenAPI export script, so both see the same routes. */
export function configureApp(app: INestApplication) {
  const config = app.get<ConfigService<AppConfig, true>>(ConfigService);

  app.setGlobalPrefix(API_PREFIX, { exclude: WELL_KNOWN });
  // CSV imports send up to 1 MB of text as JSON; the default limit is 100 KB.
  (app as NestExpressApplication).useBodyParser("json", { limit: "2mb" });
  // Validates request bodies against DTO class-validator rules; unknown fields are rejected.
  // stopAtFirstError: one message per field, so forms can show them directly.
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, stopAtFirstError: true }));
  // A deadlock between two users' transactions becomes a 409 "try again", not a 500.
  app.useGlobalFilters(new ConcurrencyFilter(app.get(HttpAdapterHost).httpAdapter));
  const portalCors = { origin: config.get("portalUrl", { infer: true }), credentials: true };
  const publicCors = {
    origin: true,
    credentials: false,
    allowedHeaders: ["Authorization", "Content-Type", "Accept", "Mcp-Protocol-Version", "Mcp-Session-Id"],
    exposedHeaders: ["WWW-Authenticate", "Mcp-Session-Id"],
  };
  app.enableCors((req: { url?: string }, cb: (err: Error | null, options: object) => void) =>
    cb(null, PUBLIC_PATH.test(req.url ?? "") ? publicCors : portalCors),
  );
  app.enableShutdownHooks(); // closes the Prisma client + pg pool on SIGINT/SIGTERM
  setupSwagger(app);
}
