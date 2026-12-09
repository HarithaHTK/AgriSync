import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { McpToken, User } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { CreatedMcpTokenDto, CreateMcpTokenDto, McpAccessDto, McpConnectionDto, McpTokenDto } from "./dto/mcp.dto.js";
import { displayPrefix, generateToken, hashSecret, MCP_SCOPE, tokenType } from "./oauth/oauth-utils.js";

/** Roles that have Insights, so they can use the MCP server. Admins don't. */
export const MCP_ROLES: readonly User["role"][] = ["BUYER", "SELLER", "SUPPLIER"];

/** A user can have this many working personal tokens at once. */
const MAX_PERSONAL_TOKENS = 20;
/** lastUsedAt is written at most this often per token, so busy AI tools don't write on every call. */
const LAST_USED_EVERY_MS = 60_000;

export interface McpPrincipal {
  user: User;
  token: McpToken;
}

const iso = (d: Date | null) => (d ? d.toISOString() : null);

function toTokenDto(t: McpToken, now = new Date()): McpTokenDto {
  return {
    id: t.id,
    name: t.name,
    prefix: t.prefix,
    scope: t.scope,
    createdAt: t.createdAt.toISOString(),
    lastUsedAt: iso(t.lastUsedAt),
    expiresAt: iso(t.expiresAt),
    expired: !!t.expiresAt && t.expiresAt <= now,
  };
}

/** Personal access tokens, OAuth connections, and checking the Bearer token on each MCP request. */
@Injectable()
export class McpTokensService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The user and token behind a Bearer token, or null if it's unknown, revoked or expired, or the user can't use MCP.
   * Only access tokens (personal or OAuth) work here; refresh tokens and codes don't.
   */
  async verify(bearer: string): Promise<McpPrincipal | null> {
    const type = tokenType(bearer);
    if (type !== "personal" && type !== "access") return null;
    const token = await this.prisma.mcpToken.findUnique({ where: { tokenHash: hashSecret(bearer) }, include: { user: true } });
    if (!token || token.revokedAt) return null;
    const now = new Date();
    if (token.expiresAt && token.expiresAt <= now) return null;
    if (!token.scope.split(" ").includes(MCP_SCOPE)) return null;
    if (!MCP_ROLES.includes(token.user.role) || token.user.suspendedAt) return null;
    if (!token.lastUsedAt || now.getTime() - token.lastUsedAt.getTime() > LAST_USED_EVERY_MS) {
      await this.prisma.mcpToken.update({ where: { id: token.id }, data: { lastUsedAt: now } }).catch(() => {});
    }
    const { user, ...rest } = token;
    return { user, token: rest };
  }

  /** The user's personal tokens and the AI tools they connected with OAuth. */
  async list(user: User): Promise<McpAccessDto> {
    const now = new Date();
    const [personal, oauth] = await Promise.all([
      this.prisma.mcpToken.findMany({
        where: { userId: user.id, kind: "PERSONAL", revokedAt: null },
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.mcpToken.findMany({
        where: { userId: user.id, kind: "OAUTH", clientId: { not: null } },
        include: { client: true },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    // A connection is live while its newest token can still be refreshed; rotated tokens of it count towards
    // "connected since" and "last used".
    const byClient = new Map<string, McpConnectionDto & { live: boolean; lastUsed: number }>();
    for (const t of oauth) {
      const client = t.client!;
      const entry = byClient.get(client.id) ?? {
        clientId: client.id,
        name: client.name,
        redirectHosts: [...new Set(client.redirectUris.map(hostOf))],
        scope: t.scope,
        connectedAt: t.createdAt.toISOString(),
        lastUsedAt: null,
        live: false,
        lastUsed: 0,
      };
      if (!t.revokedAt && (!t.refreshExpiresAt || t.refreshExpiresAt > now)) entry.live = true;
      const used = t.lastUsedAt?.getTime() ?? 0;
      if (used > entry.lastUsed) {
        entry.lastUsed = used;
        entry.lastUsedAt = t.lastUsedAt!.toISOString();
      }
      byClient.set(client.id, entry);
    }
    const connections = [...byClient.values()]
      .filter((c) => c.live)
      .map(({ live: _live, lastUsed: _lastUsed, ...c }) => c);

    return { tokens: personal.map((t) => toTokenDto(t, now)), connections };
  }

  /** Creates a personal access token. The secret is returned once; only its hash is kept. */
  async createPersonal(user: User, dto: CreateMcpTokenDto): Promise<CreatedMcpTokenDto> {
    const active = await this.prisma.mcpToken.count({
      where: { userId: user.id, kind: "PERSONAL", revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
    });
    if (active >= MAX_PERSONAL_TOKENS) {
      throw new BadRequestException(`You can have up to ${MAX_PERSONAL_TOKENS} tokens. Revoke one you no longer use first.`);
    }
    const secret = generateToken("personal");
    const created = await this.prisma.mcpToken.create({
      data: {
        userId: user.id,
        kind: "PERSONAL",
        name: dto.name,
        prefix: displayPrefix(secret),
        tokenHash: hashSecret(secret),
        scope: MCP_SCOPE,
        expiresAt: dto.expiresInDays ? new Date(Date.now() + dto.expiresInDays * 86_400_000) : null,
      },
    });
    return { ...toTokenDto(created), token: secret };
  }

  /** Revokes one of the user's personal tokens. AI tools using it stop working at once. */
  async revokePersonal(user: User, id: string): Promise<void> {
    const { count } = await this.prisma.mcpToken.updateMany({
      where: { id, userId: user.id, kind: "PERSONAL", revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (!count) throw new NotFoundException("Token not found.");
  }

  /** Disconnects an AI tool connected with OAuth: all its access and refresh tokens for this user stop working. */
  async revokeConnection(user: User, clientId: string): Promise<void> {
    const { count } = await this.prisma.mcpToken.updateMany({
      where: { userId: user.id, clientId, kind: "OAUTH", revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (!count) throw new NotFoundException("Connection not found.");
  }
}

function hostOf(uri: string): string {
  try {
    const u = new URL(uri);
    return u.host || `${u.protocol}//`;
  } catch {
    return uri;
  }
}
