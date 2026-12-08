import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { InsightsToolsModule } from "../insights-tools/insights-tools.module.js";
import { AssistantChatsController, AssistantChatStreamController } from "./assistant-chats.controller.js";
import { AssistantChatsService } from "./assistant-chats.service.js";
import { AssistantStreamController } from "./assistant-stream.controller.js";
import { AssistantController } from "./assistant.controller.js";
import { AssistantService } from "./assistant.service.js";
import { GeminiService } from "./gemini.service.js";

/** In-portal AI assistant on Gemini (Vertex AI or the Gemini API). See README → AI assistant. */
@Module({
  imports: [AuthModule, InsightsToolsModule],
  controllers: [AssistantController, AssistantStreamController, AssistantChatsController, AssistantChatStreamController],
  providers: [GeminiService, AssistantService, AssistantChatsService],
})
export class AssistantModule {}
