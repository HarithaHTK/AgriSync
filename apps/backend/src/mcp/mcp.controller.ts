import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Req, Res, UseGuards } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { Response } from "express";
import { RequireAi } from "../ai-settings/ai-feature.guard.js";
import { AuthGuard, CurrentUser, Roles } from "../auth/auth.guard.js";
import { SESSION_COOKIE } from "../auth/auth.service.js";
import type { AppConfig } from "../config/configuration.js";
import type { User } from "../generated/prisma/client.js";
import { AiDataAccessDto, CreatedMcpTokenDto, CreateMcpTokenDto, McpAccessDto, McpInfoDto, UpdateAiDataAccessDto } from "./dto/mcp.dto.js";
import { sourcesFor } from "../insights-tools/data-sources.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { McpAuthGuard, type McpRequest } from "./mcp-auth.guard.js";
import { MCP_TOOLS, McpServerFactory } from "./mcp-server.factory.js";
import { McpTokensService } from "./mcp-tokens.service.js";
import { MCP_SCOPE, mcpResourceUrl } from "./oauth/oauth-utils.js";

/** The account-wide data switches for a role's tabs. */
const accessOf = (role: User["role"], disabled: string[]): AiDataAccessDto => ({
  sources: sourcesFor(role).map(({ key, label, description, tools }) => ({ key, label, description, tools, enabled: !disabled.includes(key) })),
});

/**
 * The MCP endpoint itself (Streamable HTTP, stateless): each POST is one JSON-RPC message from the user's AI tool,
 * answered with JSON. GET (server-sent event stream) and DELETE (end session) aren't needed without sessions.
 */
@ApiTags("mcp")
@Controller("mcp")
export class McpController {
  constructor(private readonly servers: McpServerFactory) {}

  @Post()
  @UseGuards(McpAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "MCP endpoint (Streamable HTTP)",
    description:
      "JSON-RPC for the Model Context Protocol: point an AI tool here. Authorization: Bearer with a personal token " +
      "(MCP server page) or an OAuth access token. Tools are read-only and see only your own insights.",
  })
  @ApiOkResponse({ description: "JSON-RPC response." })
  @ApiUnauthorizedResponse({ description: "Missing, invalid, expired or revoked token. WWW-Authenticate points to OAuth discovery." })
  async handle(@Req() req: McpRequest, @Res() res: Response): Promise<void> {
    const server = this.servers.build(req.mcp!.user);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  }

  @Get()
  @ApiOperation({ summary: "Not used (stateless MCP server)", description: "Always 405: this server doesn't open event streams." })
  get(@Res() res: Response): void {
    this.methodNotAllowed(res);
  }

  @Delete()
  @ApiOperation({ summary: "Not used (stateless MCP server)", description: "Always 405: there are no sessions to end." })
  delete(@Res() res: Response): void {
    this.methodNotAllowed(res);
  }

  private methodNotAllowed(res: Response) {
    res
      .status(405)
      .setHeader("Allow", "POST")
      .json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed. Send MCP messages with POST." }, id: null });
  }
}

/** The portal's MCP server page: the URL to use, personal tokens, and AI tools connected with OAuth. */
@ApiTags("mcp")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in as an admin." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER", "SUPPLIER")
@Controller("mcp")
export class McpAccessController {
  constructor(
    private readonly tokens: McpTokensService,
    private readonly config: ConfigService<AppConfig, true>,
    private readonly prisma: PrismaService,
  ) {}

  @Get("data-access")
  @ApiOperation({
    summary: "Which data any AI may read",
    description:
      "The account-wide switches: a tab turned off here can't be read by AI tools connected over MCP, the assistant, " +
      "AI chat or AI briefs, whatever a chat's own settings say.",
  })
  @ApiOkResponse({ type: AiDataAccessDto })
  dataAccess(@CurrentUser() user: User): AiDataAccessDto {
    return accessOf(user.role, user.aiDisabledSources);
  }

  @Put("data-access")
  @ApiOperation({ summary: "Choose which data any AI may read", description: "Applies at once to every AI, including tools already connected." })
  @ApiOkResponse({ type: AiDataAccessDto })
  @ApiBadRequestResponse({ description: "Unknown data tabs." })
  async setDataAccess(@CurrentUser() user: User, @Body() dto: UpdateAiDataAccessDto): Promise<AiDataAccessDto> {
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { aiDisabledSources: [...new Set(dto.disabledSources)] },
      select: { aiDisabledSources: true },
    });
    return accessOf(user.role, updated.aiDisabledSources);
  }

  @Get("info")
  @ApiOperation({ summary: "MCP server URL and tools", description: "What to give your AI tool, and what it can read." })
  @ApiOkResponse({ type: McpInfoDto })
  info(): McpInfoDto {
    return { url: mcpResourceUrl(this.config.get("mcp.publicUrl", { infer: true })), scope: MCP_SCOPE, tools: MCP_TOOLS };
  }

  @Get("tokens")
  @ApiOperation({ summary: "Your MCP access", description: "Your personal tokens and the AI tools you connected with OAuth." })
  @ApiOkResponse({ type: McpAccessDto })
  list(@CurrentUser() user: User): Promise<McpAccessDto> {
    return this.tokens.list(user);
  }

  @Post("tokens")
  @RequireAi("mcp")
  @ApiOperation({ summary: "Create a personal token", description: "Read-only access to your insights. The token is shown only once." })
  @ApiCreatedResponse({ type: CreatedMcpTokenDto })
  @ApiBadRequestResponse({ description: "Invalid name or expiry, or too many tokens." })
  create(@CurrentUser() user: User, @Body() dto: CreateMcpTokenDto): Promise<CreatedMcpTokenDto> {
    return this.tokens.createPersonal(user, dto);
  }

  @Delete("tokens/:id")
  @HttpCode(204)
  @ApiOperation({ summary: "Revoke a personal token", description: "AI tools using it stop working at once." })
  @ApiNoContentResponse({ description: "Revoked." })
  @ApiNotFoundResponse({ description: "No such token of yours." })
  async revoke(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string): Promise<void> {
    await this.tokens.revokePersonal(user, id);
  }

  @Delete("connections/:clientId")
  @HttpCode(204)
  @ApiOperation({ summary: "Disconnect an AI tool", description: "Revokes every OAuth token that tool has for you." })
  @ApiNoContentResponse({ description: "Disconnected." })
  @ApiNotFoundResponse({ description: "No such connection." })
  async disconnect(@CurrentUser() user: User, @Param("clientId", ParseUUIDPipe) clientId: string): Promise<void> {
    await this.tokens.revokeConnection(user, clientId);
  }
}
