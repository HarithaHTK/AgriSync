import { Body, Controller, Get, Header, HttpCode, Post, Query, Res, UseGuards } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiExcludeEndpoint,
  ApiFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import type { Response } from "express";
import { AuthGuard, CurrentUser } from "../../auth/auth.guard.js";
import { SESSION_COOKIE } from "../../auth/auth.service.js";
import type { AppConfig } from "../../config/configuration.js";
import type { User } from "../../generated/prisma/client.js";
import { OAuthAuthorizeParamsDto, OAuthConsentDto, OAuthDecisionDto, OAuthDecisionResultDto } from "../dto/mcp.dto.js";
import { OAuthError, OAuthService } from "./oauth.service.js";

/** The authorization request parameters the consent page needs, in a fixed order. */
const AUTHORIZE_PARAMS = [
  "client_id",
  "redirect_uri",
  "response_type",
  "code_challenge",
  "code_challenge_method",
  "state",
  "scope",
  "resource",
] as const;

const TOKEN_ERRORS =
  "OAuth error `{ error, error_description }`: invalid_request, invalid_grant (bad, expired or reused code / refresh " +
  "token, PKCE mismatch), invalid_scope, invalid_target, unsupported_grant_type.";

/**
 * OAuth 2.1 for the MCP server, so AI tools that support it (claude.ai, Claude Desktop, ChatGPT, …) can connect with
 * a sign-in and an Allow button instead of a pasted token.
 */
@ApiTags("mcp")
@Controller("oauth")
export class OAuthController {
  constructor(
    private readonly oauth: OAuthService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  @Post("register")
  @ApiOperation({
    summary: "Register an AI tool (OAuth dynamic client registration)",
    description: "RFC 7591. Clients are public: no secret, PKCE S256 required. Returns the client_id to use.",
  })
  @ApiBody({
    schema: {
      type: "object",
      required: ["redirect_uris"],
      properties: {
        client_name: { type: "string", example: "Claude" },
        redirect_uris: { type: "array", items: { type: "string" }, example: ["https://claude.ai/api/mcp/auth_callback"] },
        grant_types: { type: "array", items: { type: "string" } },
        response_types: { type: "array", items: { type: "string" } },
        token_endpoint_auth_method: { type: "string", example: "none" },
      },
    },
  })
  @ApiBadRequestResponse({ description: "OAuth error: invalid_redirect_uri or invalid_client_metadata." })
  register(@Body() body: Record<string, unknown>) {
    return this.oauth.register(body);
  }

  @Get("authorize")
  @ApiOperation({
    summary: "Start connecting an AI tool (OAuth authorization endpoint)",
    description:
      "Checks the request and sends the browser to the portal's consent page, where the user signs in and allows or " +
      "denies the tool. Requires response_type=code and PKCE (S256).",
  })
  @ApiFoundResponse({ description: "To the consent page, or back to the AI tool with an error." })
  async authorize(@Query() query: Record<string, unknown>, @Res() res: Response): Promise<void> {
    const params: Record<string, string> = {};
    for (const key of AUTHORIZE_PARAMS) if (typeof query[key] === "string") params[key] = query[key];
    const consent = new URL("/oauth/consent", this.config.get("portalUrl", { infer: true }));
    try {
      const checked = await this.oauth.checkAuthorize(params);
      if ("errorRedirect" in checked) return res.redirect(302, checked.errorRedirect);
      for (const [k, v] of Object.entries(params)) consent.searchParams.set(k, v);
    } catch (e) {
      // Can't trust the redirect_uri: show the problem on our own page instead of redirecting to it.
      const description = e instanceof OAuthError ? (e.getResponse() as { error_description: string }).error_description : "Invalid request.";
      consent.searchParams.set("error_description", description);
    }
    res.redirect(302, consent.toString());
  }

  @Get("authorize/consent")
  @UseGuards(AuthGuard)
  @ApiCookieAuth(SESSION_COOKIE)
  @ApiOperation({ summary: "What the consent page shows", description: "The AI tool's name, where it'll send you back, and what it can read." })
  @ApiOkResponse({ type: OAuthConsentDto })
  @ApiBadRequestResponse({ description: "The authorization request isn't valid." })
  @ApiUnauthorizedResponse({ description: "Not signed in." })
  consent(@Query() query: OAuthAuthorizeParamsDto): Promise<OAuthConsentDto> {
    return this.oauth.consentDetails(query);
  }

  @Post("authorize/decision")
  @HttpCode(200)
  @UseGuards(AuthGuard)
  @ApiCookieAuth(SESSION_COOKIE)
  @ApiOperation({
    summary: "Allow or deny an AI tool",
    description: "From the consent page. Allowing issues a one-time code (valid 5 minutes) for the tool to exchange for tokens.",
  })
  @ApiOkResponse({ type: OAuthDecisionResultDto })
  @ApiBadRequestResponse({ description: "The authorization request isn't valid." })
  @ApiUnauthorizedResponse({ description: "Not signed in." })
  async decision(@CurrentUser() user: User, @Body() dto: OAuthDecisionDto): Promise<OAuthDecisionResultDto> {
    const { approve, ...params } = dto;
    return { redirectTo: await this.oauth.decide(user, params, approve) };
  }

  @Post("token")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @Header("Pragma", "no-cache")
  @ApiConsumes("application/x-www-form-urlencoded", "application/json")
  @ApiOperation({
    summary: "Get or refresh tokens (OAuth token endpoint)",
    description:
      "grant_type=authorization_code (code, code_verifier, client_id, redirect_uri) or refresh_token (refresh_token, " +
      "client_id). Refresh tokens rotate: each one works once, and reusing an old one disconnects the tool.",
  })
  @ApiBody({
    schema: {
      type: "object",
      required: ["grant_type", "client_id"],
      properties: {
        grant_type: { type: "string", enum: ["authorization_code", "refresh_token"] },
        client_id: { type: "string" },
        code: { type: "string" },
        code_verifier: { type: "string" },
        redirect_uri: { type: "string" },
        refresh_token: { type: "string" },
        resource: { type: "string" },
        scope: { type: "string" },
      },
    },
  })
  @ApiOkResponse({
    schema: {
      type: "object",
      properties: {
        access_token: { type: "string" },
        token_type: { type: "string", example: "Bearer" },
        expires_in: { type: "number", example: 3600 },
        refresh_token: { type: "string" },
        scope: { type: "string", example: "insights:read" },
      },
    },
  })
  @ApiBadRequestResponse({ description: TOKEN_ERRORS })
  token(@Body() body: Record<string, unknown>) {
    return this.oauth.token(body);
  }

  @Post("revoke")
  @HttpCode(200)
  @ApiConsumes("application/x-www-form-urlencoded", "application/json")
  @ApiOperation({ summary: "Revoke a token (RFC 7009)", description: "Access or refresh token. Revokes the whole connection." })
  @ApiBody({ schema: { type: "object", required: ["token"], properties: { token: { type: "string" }, token_type_hint: { type: "string" } } } })
  @ApiOkResponse({ description: "Revoked, or the token was unknown." })
  async revoke(@Body() body: Record<string, unknown>): Promise<void> {
    await this.oauth.revoke(body);
  }
}

/**
 * Discovery documents at the root of the origin (outside the /api prefix, see app.setup.ts). The portal forwards
 * /.well-known/* here, so they're served on the public URL MCP clients connect to.
 */
@Controller(".well-known")
export class WellKnownController {
  constructor(private readonly oauth: OAuthService) {}

  @Get("oauth-protected-resource")
  @ApiExcludeEndpoint()
  protectedResource() {
    return this.oauth.protectedResourceMetadata();
  }

  @Get("oauth-protected-resource/api/mcp")
  @ApiExcludeEndpoint()
  protectedResourceForMcp() {
    return this.oauth.protectedResourceMetadata();
  }

  @Get("oauth-authorization-server")
  @ApiExcludeEndpoint()
  authorizationServer() {
    return this.oauth.authorizationServerMetadata();
  }
}
