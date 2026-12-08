import { ApiProperty, ApiPropertyOptional, ApiSchema } from "@nestjs/swagger";
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateIf } from "class-validator";
import { DATA_SOURCE_KEYS } from "../../insights-tools/data-sources.js";
import { Transform } from "class-transformer";

export const TOKEN_LIFETIMES = [30, 90, 365] as const;

// Validators run bottom-up and stop at the first failure (see app.setup.ts).
@ApiSchema({ name: "CreateMcpTokenRequest" })
export class CreateMcpTokenDto {
  @ApiProperty({ example: "Claude Code on my laptop", maxLength: 60 })
  @MaxLength(60, { message: "Name can be at most 60 characters." })
  @IsNotEmpty({ message: "Give the token a name." })
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString({ message: "Give the token a name." })
  name: string;

  @ApiPropertyOptional({
    enum: TOKEN_LIFETIMES,
    nullable: true,
    description: "Days until the token stops working. null: it never expires (until you revoke it).",
  })
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsIn(TOKEN_LIFETIMES, { message: "Expiry must be 30, 90 or 365 days, or never." })
  expiresInDays?: (typeof TOKEN_LIFETIMES)[number] | null;
}

@ApiSchema({ name: "McpToken", description: "A personal access token for the MCP server. The secret is never shown again." })
export class McpTokenDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty() name: string;
  @ApiProperty({ example: "agsk_Xy3q9Lm", description: "Start of the token, to tell tokens apart." }) prefix: string;
  @ApiProperty({ example: "insights:read" }) scope: string;
  @ApiProperty({ format: "date-time" }) createdAt: string;
  @ApiProperty({ type: String, nullable: true, format: "date-time" }) lastUsedAt: string | null;
  @ApiProperty({ type: String, nullable: true, format: "date-time", description: "null: never expires." }) expiresAt: string | null;
  @ApiProperty({ description: "True once the expiry date has passed." }) expired: boolean;
}

@ApiSchema({ name: "CreatedMcpToken" })
export class CreatedMcpTokenDto extends McpTokenDto {
  @ApiProperty({ description: "The token itself. Shown only this once: copy it into your AI tool now." }) token: string;
}

@ApiSchema({ name: "McpConnection", description: "An AI tool connected with OAuth." })
export class McpConnectionDto {
  @ApiProperty({ format: "uuid" }) clientId: string;
  @ApiProperty({ example: "Claude" }) name: string;
  @ApiProperty({ type: [String], description: "Where the tool asked to be sent back after you allowed it." }) redirectHosts: string[];
  @ApiProperty({ example: "insights:read" }) scope: string;
  @ApiProperty({ format: "date-time" }) connectedAt: string;
  @ApiProperty({ type: String, nullable: true, format: "date-time" }) lastUsedAt: string | null;
}

@ApiSchema({ name: "McpAccess" })
export class McpAccessDto {
  @ApiProperty({ type: [McpTokenDto] }) tokens: McpTokenDto[];
  @ApiProperty({ type: [McpConnectionDto] }) connections: McpConnectionDto[];
}

@ApiSchema({ name: "McpTool" })
export class McpToolInfoDto {
  @ApiProperty({ example: "get_market_insights" }) name: string;
  @ApiProperty({ example: "Market insights" }) title: string;
  @ApiProperty() description: string;
  @ApiProperty({ example: "Market", description: "The Insights tab the same data appears on." }) tab: string;
}

@ApiSchema({ name: "McpInfo" })
export class McpInfoDto {
  @ApiProperty({ example: "https://agrisync.example/api/mcp", description: "The URL to give your AI tool." }) url: string;
  @ApiProperty({ example: "insights:read" }) scope: string;
  @ApiProperty({ type: [McpToolInfoDto] }) tools: McpToolInfoDto[];
}

/** The authorization request, as the AI tool sent it to /api/oauth/authorize and the consent page passes it back. */
@ApiSchema({ name: "OAuthAuthorizationRequest" })
export class OAuthAuthorizeParamsDto {
  @ApiProperty() @IsString() client_id: string;
  @ApiProperty() @IsString() redirect_uri: string;
  @ApiProperty({ example: "code" }) @IsString() response_type: string;
  @ApiProperty() @IsString() code_challenge: string;
  @ApiProperty({ example: "S256" }) @IsString() code_challenge_method: string;
  @ApiPropertyOptional() @IsOptional() @IsString() state?: string;
  @ApiPropertyOptional({ example: "insights:read" }) @IsOptional() @IsString() scope?: string;
  @ApiPropertyOptional({ description: "The MCP server URL (RFC 8707)." }) @IsOptional() @IsString() resource?: string;
}

@ApiSchema({ name: "OAuthDecisionRequest" })
export class OAuthDecisionDto extends OAuthAuthorizeParamsDto {
  @ApiProperty({ description: "true: Allow. false: Deny." }) @IsBoolean() approve: boolean;
}

@ApiSchema({ name: "OAuthConsentDetails", description: "What the consent page shows before the user allows an AI tool." })
export class OAuthConsentDto {
  @ApiProperty({ example: "Claude" }) clientName: string;
  @ApiProperty({ example: "claude.ai" }) redirectHost: string;
  @ApiProperty({ type: [String], example: ["insights:read"] }) scopes: string[];
}

@ApiSchema({ name: "OAuthDecision" })
export class OAuthDecisionResultDto {
  @ApiProperty({ description: "Send the browser here: back to the AI tool, with a code (allowed) or an error (denied)." })
  redirectTo: string;
}

@ApiSchema({ name: "AiDataSourceAccess", description: "A data tab and whether any AI may read it." })
export class AiDataSourceAccessDto {
  @ApiProperty({ enum: DATA_SOURCE_KEYS, enumName: "AssistantChatDataSourceKey" }) key: string;
  @ApiProperty({ example: "Market" }) label: string;
  @ApiProperty({ example: "Market-wide supply and demand, open demand posts and offers for sale." }) description: string;
  @ApiProperty({ type: [String], example: ["get_market_insights"], description: "The insights (MCP) tools that read this tab's data." })
  tools: string[];
  @ApiProperty({ description: "False: no AI (connected AI tools, the assistant, AI chat, briefs) may read this tab." }) enabled: boolean;
}

@ApiSchema({ name: "AiDataAccess", description: "Which data tabs any AI may read for this user: the account-wide switches on the MCP server page." })
export class AiDataAccessDto {
  @ApiProperty({ type: [AiDataSourceAccessDto], description: "The tabs this user's role has, in menu order." }) sources: AiDataSourceAccessDto[];
}

@ApiSchema({ name: "UpdateAiDataAccessRequest" })
export class UpdateAiDataAccessDto {
  @ApiProperty({
    isArray: true,
    enum: DATA_SOURCE_KEYS,
    enumName: "AssistantChatDataSourceKey",
    example: ["business"],
    description: "The tabs no AI may read. Empty: all of them may be read.",
  })
  @IsIn(DATA_SOURCE_KEYS, { each: true, message: `Data tabs must be among: ${DATA_SOURCE_KEYS.join(", ")}.` })
  @ArrayMaxSize(DATA_SOURCE_KEYS.length, { message: "Too many data tabs." })
  @IsArray({ message: "Data tabs must be a list." })
  disabledSources: string[];
}
