import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { InsightsToolsModule } from "../insights-tools/insights-tools.module.js";
import { McpAuthGuard } from "./mcp-auth.guard.js";
import { McpServerFactory } from "./mcp-server.factory.js";
import { McpTokensService } from "./mcp-tokens.service.js";
import { McpAccessController, McpController } from "./mcp.controller.js";
import { OAuthController, WellKnownController } from "./oauth/oauth.controller.js";
import { OAuthService } from "./oauth/oauth.service.js";

/** MCP server for users' own AI tools: /api/mcp, personal tokens, and OAuth 2.1 (see README → MCP server). */
@Module({
  imports: [AuthModule, InsightsToolsModule],
  controllers: [McpController, McpAccessController, OAuthController, WellKnownController],
  providers: [McpTokensService, McpAuthGuard, McpServerFactory, OAuthService],
})
export class McpModule {}
