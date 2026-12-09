import { Global, Module } from "@nestjs/common";
import { GeminiService } from "../assistant/gemini.service.js";
import { AuthModule } from "../auth/auth.module.js";
import { AiFeatureGuard } from "./ai-feature.guard.js";
import { AiSettingsController } from "./ai-settings.controller.js";
import { AiSettingsService } from "./ai-settings.service.js";

/**
 * System-wide AI switches (Manage AI page) and the guard that enforces them. Global, because the assistant, AI chat,
 * briefs and MCP all check it. Also provides the one GeminiService, so "is Gemini set up" has a single answer.
 */
@Global()
@Module({
  imports: [AuthModule],
  controllers: [AiSettingsController],
  providers: [GeminiService, AiSettingsService, AiFeatureGuard],
  exports: [GeminiService, AiSettingsService, AiFeatureGuard],
})
export class AiSettingsModule {}
