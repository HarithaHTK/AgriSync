import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { randomUUID } from "node:crypto";
import { AiSettingsService } from "../../ai-settings/ai-settings.service.js";
import type { AppConfig } from "../../config/configuration.js";
import type { OAuthClient, User } from "../../generated/prisma/client.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import type { OAuthAuthorizeParamsDto, OAuthConsentDto } from "../dto/mcp.dto.js";
import { MCP_ROLES } from "../mcp-tokens.service.js";
import {
  displayPrefix,
  generateToken,
  hashSecret,
  isAllowedRedirectUri,
  isValidCodeChallenge,
  MCP_SCOPES,
  mcpResourceUrl,
  parseScope,
  redirectUriMatches,
  resourceMatches,
  verifyPkce,
  withParams,
} from "./oauth-utils.js";

const CODE_TTL_MS = 5 * 60_000;
const MAX_REDIRECT_URIS = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An OAuth error response (RFC 6749 §5.2): `{ error, error_description }`, as the HTTP body. */
export class OAuthError extends HttpException {
  constructor(error: string, description: string, status: number = HttpStatus.BAD_REQUEST) {
    super({ error, error_description: description }, status);
  }
}

type FormBody = Record<string, unknown>;
const str = (body: FormBody, key: string): string | undefined => {
  const v = body?.[key];
  return typeof v === "string" && v.length ? v : undefined;
};

export interface TokenResponse {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token: string;
  scope: string;
}

/**
 * OAuth 2.1 authorization server for the MCP server: dynamic client registration (RFC 7591), authorization code with
 * PKCE S256, rotating refresh tokens with reuse detection, revocation (RFC 7009), and the metadata documents
 * (RFC 8414, RFC 9728) MCP clients use to find all of this.
 */
@Injectable()
export class OAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<AppConfig, true>,
    private readonly aiSettings: AiSettingsService,
  ) {}

  private async mcpOn(): Promise<boolean> {
    return (await this.aiSettings.effective()).mcp;
  }

  get publicUrl(): string {
    return this.config.get("mcp.publicUrl", { infer: true });
  }

  get resource(): string {
    return mcpResourceUrl(this.publicUrl);
  }

  /** RFC 9728: tells MCP clients which authorization server protects /api/mcp. */
  protectedResourceMetadata() {
    return {
      resource: this.resource,
      authorization_servers: [this.publicUrl],
      scopes_supported: [...MCP_SCOPES],
      bearer_methods_supported: ["header"],
      resource_name: "AgriSync insights",
      resource_documentation: `${this.publicUrl}/api/docs`,
    };
  }

  /** RFC 8414 authorization server metadata. */
  authorizationServerMetadata() {
    const base = this.publicUrl;
    return {
      issuer: base,
      authorization_endpoint: `${base}/api/oauth/authorize`,
      token_endpoint: `${base}/api/oauth/token`,
      registration_endpoint: `${base}/api/oauth/register`,
      revocation_endpoint: `${base}/api/oauth/revoke`,
      response_types_supported: ["code"],
      response_modes_supported: ["query"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
      revocation_endpoint_auth_methods_supported: ["none"],
      scopes_supported: [...MCP_SCOPES],
      service_documentation: `${base}/api/docs`,
    };
  }

  /** RFC 7591 dynamic client registration. Every client is public (no secret) and must use PKCE. */
  async register(body: FormBody) {
    const rawUris = body?.redirect_uris;
    if (!Array.isArray(rawUris) || !rawUris.length || rawUris.length > MAX_REDIRECT_URIS) {
      throw new OAuthError("invalid_redirect_uri", `Send 1 to ${MAX_REDIRECT_URIS} redirect_uris.`);
    }
    if (!rawUris.every((u): u is string => typeof u === "string" && isAllowedRedirectUri(u))) {
      throw new OAuthError(
        "invalid_redirect_uri",
        "Redirect URIs must be https, http on localhost, or an app's own scheme, without a fragment.",
      );
    }
    const grantTypes = body.grant_types;
    if (Array.isArray(grantTypes) && grantTypes.some((g) => g !== "authorization_code" && g !== "refresh_token")) {
      throw new OAuthError("invalid_client_metadata", "Only the authorization_code and refresh_token grants are supported.");
    }
    const responseTypes = body.response_types;
    if (Array.isArray(responseTypes) && responseTypes.some((r) => r !== "code")) {
      throw new OAuthError("invalid_client_metadata", "Only the code response type is supported.");
    }
    const name = (str(body, "client_name") ?? "AI tool").trim().slice(0, 100) || "AI tool";
    const client = await this.prisma.oAuthClient.create({ data: { name, redirectUris: [...new Set(rawUris)] } });
    return {
      client_id: client.id,
      client_id_issued_at: Math.floor(client.createdAt.getTime() / 1000),
      client_name: client.name,
      redirect_uris: client.redirectUris,
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      scope: MCP_SCOPES.join(" "),
    };
  }

  /**
   * Checks an authorization request. Errors that mean we can't trust the redirect URI (unknown client, unregistered
   * URI) are thrown and shown to the user; everything else comes back as a redirect to the client with `error=…`.
   */
  async checkAuthorize(
    p: Partial<OAuthAuthorizeParamsDto>,
  ): Promise<{ client: OAuthClient; scope: string; redirectUri: string; resource: string } | { errorRedirect: string }> {
    const client = p.client_id && UUID.test(p.client_id) ? await this.prisma.oAuthClient.findUnique({ where: { id: p.client_id } }) : null;
    if (!client) throw new OAuthError("invalid_client", "This AI tool isn't registered. Remove it and add AgriSync again.");
    if (!p.redirect_uri || !redirectUriMatches(client.redirectUris, p.redirect_uri)) {
      throw new OAuthError("invalid_request", "The redirect_uri doesn't match the ones this AI tool registered.");
    }
    const fail = (error: string, description: string) => ({
      errorRedirect: withParams(p.redirect_uri!, { error, error_description: description, state: p.state, iss: this.publicUrl }),
    });
    if (p.response_type !== "code") return fail("unsupported_response_type", "Only response_type=code is supported.");
    if (p.code_challenge_method !== "S256" || !p.code_challenge || !isValidCodeChallenge(p.code_challenge)) {
      return fail("invalid_request", "PKCE with code_challenge_method=S256 is required.");
    }
    const scope = parseScope(p.scope);
    if (!scope) return fail("invalid_scope", `Only these scopes are available: ${MCP_SCOPES.join(" ")}.`);
    if (!resourceMatches(this.publicUrl, p.resource)) {
      return fail("invalid_target", `The resource must be ${this.resource}.`);
    }
    return { client, scope, redirectUri: p.redirect_uri, resource: this.resource };
  }

  /** What the consent page shows. Throws for a bad request (the page shows the message instead). */
  async consentDetails(p: OAuthAuthorizeParamsDto): Promise<OAuthConsentDto> {
    const checked = await this.checkAuthorize(p);
    if ("errorRedirect" in checked) throw new OAuthError("invalid_request", "This sign-in link isn't valid. Start again from your AI tool.");
    return { clientName: checked.client.name, redirectHost: redirectHost(checked.redirectUri), scopes: checked.scope.split(" ") };
  }

  /** The user allowed or denied the AI tool on the consent page: where to send the browser back to. */
  async decide(user: User, p: OAuthAuthorizeParamsDto, approve: boolean): Promise<string> {
    const checked = await this.checkAuthorize(p);
    if ("errorRedirect" in checked) return checked.errorRedirect;
    const back = (params: Record<string, string | undefined>) =>
      withParams(checked.redirectUri, { ...params, state: p.state, iss: this.publicUrl });
    if (!approve) return back({ error: "access_denied", error_description: "You didn't allow access." });
    if (!(await this.mcpOn())) {
      return back({ error: "temporarily_unavailable", error_description: "An administrator has turned AI tools off." });
    }
    if (!MCP_ROLES.includes(user.role)) {
      return back({ error: "access_denied", error_description: "Admin accounts can't connect AI tools." });
    }
    const code = generateToken("code");
    await this.prisma.oAuthCode.create({
      data: {
        codeHash: hashSecret(code),
        clientId: checked.client.id,
        userId: user.id,
        redirectUri: checked.redirectUri,
        codeChallenge: p.code_challenge,
        scope: checked.scope,
        resource: checked.resource,
        expiresAt: new Date(Date.now() + CODE_TTL_MS),
      },
    });
    return back({ code });
  }

  /** The token endpoint: authorization_code or refresh_token grant. */
  async token(body: FormBody): Promise<TokenResponse> {
    const grant = str(body, "grant_type");
    if (!(await this.mcpOn())) throw new OAuthError("invalid_grant", "An administrator has turned AI tools off. Try again later.");
    if (grant === "authorization_code") return this.exchangeCode(body);
    if (grant === "refresh_token") return this.refresh(body);
    throw new OAuthError("unsupported_grant_type", "Use grant_type=authorization_code or refresh_token.");
  }

  private async exchangeCode(body: FormBody): Promise<TokenResponse> {
    const code = str(body, "code");
    const verifier = str(body, "code_verifier");
    const clientId = str(body, "client_id");
    if (!code || !verifier || !clientId) {
      throw new OAuthError("invalid_request", "code, code_verifier and client_id are required.");
    }
    const row = await this.prisma.oAuthCode.findUnique({ where: { codeHash: hashSecret(code) }, include: { client: true, user: true } });
    if (!row || row.clientId !== clientId) throw new OAuthError("invalid_grant", "The code is invalid.");
    if (row.usedAt) {
      // A code used twice may have been stolen: revoke whatever the first use issued (RFC 6749 §4.1.2).
      await this.revokeFamily(row.id);
      throw new OAuthError("invalid_grant", "The code was already used.");
    }
    if (row.expiresAt <= new Date()) throw new OAuthError("invalid_grant", "The code has expired. Sign in again.");
    if (row.user.suspendedAt) throw new OAuthError("invalid_grant", "This account is suspended.");
    const redirectUri = str(body, "redirect_uri");
    if (redirectUri !== undefined && redirectUri !== row.redirectUri) {
      throw new OAuthError("invalid_grant", "The redirect_uri doesn't match the authorization request.");
    }
    if (!verifyPkce(verifier, row.codeChallenge)) throw new OAuthError("invalid_grant", "The code_verifier doesn't match.");
    if (!resourceMatches(this.publicUrl, str(body, "resource"))) {
      throw new OAuthError("invalid_target", `The resource must be ${this.resource}.`);
    }

    // Mark the code used only if nobody beat us to it, so a code can't be exchanged twice concurrently.
    const { count } = await this.prisma.oAuthCode.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
    if (!count) throw new OAuthError("invalid_grant", "The code was already used.");

    return this.issue({ userId: row.userId, client: row.client, scope: row.scope, familyId: row.id });
  }

  private async refresh(body: FormBody): Promise<TokenResponse> {
    const refreshToken = str(body, "refresh_token");
    const clientId = str(body, "client_id");
    if (!refreshToken || !clientId) throw new OAuthError("invalid_request", "refresh_token and client_id are required.");
    const row = await this.prisma.mcpToken.findUnique({
      where: { refreshTokenHash: hashSecret(refreshToken) },
      include: { client: true, user: true },
    });
    if (!row || row.kind !== "OAUTH" || row.clientId !== clientId || !row.client) {
      throw new OAuthError("invalid_grant", "The refresh token is invalid.");
    }
    if (row.revokedAt) {
      // An already-rotated (or revoked) refresh token came back: assume it leaked and end the whole grant.
      if (row.familyId) await this.revokeFamily(row.familyId);
      throw new OAuthError("invalid_grant", "The refresh token is no longer valid. Connect again.");
    }
    if (row.refreshExpiresAt && row.refreshExpiresAt <= new Date()) {
      throw new OAuthError("invalid_grant", "The refresh token has expired. Connect again.");
    }
    if (!MCP_ROLES.includes(row.user.role)) throw new OAuthError("invalid_grant", "This account can't use AI tools.");
    if (row.user.suspendedAt) throw new OAuthError("invalid_grant", "This account is suspended.");
    const scope = parseScope(str(body, "scope") ?? row.scope);
    if (!scope || !scope.split(" ").every((s) => row.scope.split(" ").includes(s))) {
      throw new OAuthError("invalid_scope", "A refresh can't ask for more than was granted.");
    }

    const { count } = await this.prisma.mcpToken.updateMany({ where: { id: row.id, revokedAt: null }, data: { revokedAt: new Date() } });
    if (!count) {
      if (row.familyId) await this.revokeFamily(row.familyId);
      throw new OAuthError("invalid_grant", "The refresh token is no longer valid. Connect again.");
    }
    return this.issue({ userId: row.userId, client: row.client, scope, familyId: row.familyId ?? randomUUID() });
  }

  private async issue(g: { userId: string; client: OAuthClient; scope: string; familyId: string }): Promise<TokenResponse> {
    const accessTtlS = this.config.get("mcp.accessTokenTtlMinutes", { infer: true }) * 60;
    const refreshTtlMs = this.config.get("mcp.refreshTokenTtlDays", { infer: true }) * 86_400_000;
    const access = generateToken("access");
    const refresh = generateToken("refresh");
    await this.prisma.mcpToken.create({
      data: {
        userId: g.userId,
        kind: "OAUTH",
        name: g.client.name,
        prefix: displayPrefix(access),
        tokenHash: hashSecret(access),
        refreshTokenHash: hashSecret(refresh),
        scope: g.scope,
        clientId: g.client.id,
        familyId: g.familyId,
        expiresAt: new Date(Date.now() + accessTtlS * 1000),
        refreshExpiresAt: new Date(Date.now() + refreshTtlMs),
      },
    });
    return { access_token: access, token_type: "Bearer", expires_in: accessTtlS, refresh_token: refresh, scope: g.scope };
  }

  /** RFC 7009: revokes an access or refresh token (and the rest of its grant). Unknown tokens are not an error. */
  async revoke(body: FormBody): Promise<void> {
    const token = str(body, "token");
    if (!token) throw new OAuthError("invalid_request", "token is required.");
    const hash = hashSecret(token);
    const row = await this.prisma.mcpToken.findFirst({ where: { OR: [{ tokenHash: hash }, { refreshTokenHash: hash }] } });
    if (!row) return;
    const clientId = str(body, "client_id");
    if (row.kind === "OAUTH" && clientId && clientId !== row.clientId) return;
    if (row.familyId) await this.revokeFamily(row.familyId);
    else await this.prisma.mcpToken.updateMany({ where: { id: row.id, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.mcpToken.updateMany({ where: { familyId, revokedAt: null }, data: { revokedAt: new Date() } });
  }
}

function redirectHost(uri: string): string {
  const u = new URL(uri);
  return u.host || u.protocol.replace(/:$/, "");
}
