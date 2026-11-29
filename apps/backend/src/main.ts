import { Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { configureApp } from "./app.setup.js";
import type { AppConfig } from "./config/configuration.js";
import { SWAGGER_PATH } from "./swagger.js";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);

  const port = app.get<ConfigService<AppConfig, true>>(ConfigService).get("port", { infer: true });
  await app.listen(port);
  Logger.log(`listening on http://localhost:${port}`, "Bootstrap");
  Logger.log(`API docs at http://localhost:${port}/${SWAGGER_PATH}`, "Bootstrap");
}
await bootstrap();
