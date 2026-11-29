// Writes the OpenAPI spec generated from the code to docs/openapi.yaml.
// Run with `pnpm openapi` (from the repo root). The database is not contacted.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { dump } from "js-yaml";
import { AppModule } from "../app.module.js";
import { configureApp } from "../app.setup.js";
import type { AppConfig } from "../config/configuration.js";
import { createOpenApiDocument } from "../swagger.js";

const out = resolve(import.meta.dirname, "../../../../docs/openapi.yaml");

const app = await NestFactory.create(AppModule, { logger: ["error", "warn"] });
configureApp(app);
const port = app.get<ConfigService<AppConfig, true>>(ConfigService).get("port", { infer: true });
const document = createOpenApiDocument(app, `http://localhost:${port}`);
await app.close();

const header = "# Generated from apps/backend by `pnpm openapi`. Do not edit by hand.\n";
writeFileSync(out, header + dump(document, { noRefs: true, lineWidth: 100 }));
console.log(`OpenAPI spec written to ${out}`);
