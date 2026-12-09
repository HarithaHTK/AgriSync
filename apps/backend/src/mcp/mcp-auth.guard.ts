import { type CanActivate, type ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Request, Response } from "express";
import { AiSettingsService } from "../ai-settings/ai-settings.service.js";
import type { AppConfig } from "../config/configuration.js";
import { McpTokensService, type McpPrincipal } from "./mcp-tokens.service.js";

export type McpRequest = Request & { mcp?: McpPrincipal };

/**
 * Requires `Authorization: Bearer <token>` with a working personal or OAuth access token of a BUYER, SELLER or
 * SUPPLIER. On failure answers 401 with a WWW-Authenticate header pointing at the protected resource metadata, which
 * is how MCP clients discover they can sign in with OAuth (RFC 9728 §5.1).
 */
@Injectable()
export class McpAuthGuard implements CanActivate {
  constructor(
    private readonly tokens: McpTokensService,
    private readonly config: ConfigService<AppConfig, true>,
    private readonly aiSettings: AiSettingsService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    // An admin can switch the MCP server off for everyone (Manage AI): 503, and tokens work again once it's back on.
    await this.aiSettings.assertOn("mcp");
    const req = ctx.switchToHttp().getRequest<McpRequest>();
    const res = ctx.switchToHttp().getResponse<Response>();
    const header = req.headers.authorization ?? "";
    const m = /^Bearer\s+(\S+)$/i.exec(header);
    const metadata = `${this.config.get("mcp.publicUrl", { infer: true })}/.well-known/oauth-protected-resource/api/mcp`;

    if (!m) {
      res.setHeader("WWW-Authenticate", `Bearer resource_metadata="${metadata}", scope="insights:read"`);
      throw new UnauthorizedException("Send an AgriSync MCP token as Authorization: Bearer <token>.");
    }
    const principal = await this.tokens.verify(m[1]);
    if (!principal) {
      res.setHeader(
        "WWW-Authenticate",
        `Bearer error="invalid_token", error_description="The token is invalid, expired or revoked.", resource_metadata="${metadata}"`,
      );
      throw new UnauthorizedException("The token is invalid, expired or revoked.");
    }
    req.mcp = principal;
    return true;
  }
}
