import type { INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from "@nestjs/swagger";
import { fixNullableEnums } from "./common/openapi-nullable.js";

export const SWAGGER_PATH = "api/docs";

/** Builds the OpenAPI document from the controllers' decorators. */
export function createOpenApiDocument(app: INestApplication, serverUrl?: string): OpenAPIObject {
  const builder = new DocumentBuilder()
    .setTitle("AgriSync API")
    .setDescription("AgriSync backend API. Generated from the NestJS code (`pnpm openapi`); do not edit by hand.")
    .setVersion("0.1.0")
    .addTag("health", "Service status of the backend, database and portal")
    .addTag("auth", "Portal registration, login and session")
    .addTag("admin", "Admin portal (ADMIN role only)")
    .addCookieAuth("agrisync_session")
    .addBearerAuth({ type: "http", scheme: "bearer", description: "Session token from sign-in with `client: MOBILE`." });
  if (serverUrl) builder.addServer(serverUrl);
  const document = SwaggerModule.createDocument(app, builder.build(), {
    // Use the handler name as operationId (e.g. "getHealth") instead of "HealthController_getHealth".
    operationIdFactory: (_controller, method) => method,
  });
  return fixNullableEnums(document);
}

/**
 * Serves Swagger UI at /api/docs and the raw spec at /api/docs-json and /api/docs-yaml.
 * No `servers` entry, so "Try it out" calls whichever host the docs were opened on.
 */
export function setupSwagger(app: INestApplication) {
  SwaggerModule.setup(SWAGGER_PATH, app, () => createOpenApiDocument(app), {
    jsonDocumentUrl: `${SWAGGER_PATH}-json`,
    yamlDocumentUrl: `${SWAGGER_PATH}-yaml`,
    customSiteTitle: "AgriSync API Docs",
  });
}
