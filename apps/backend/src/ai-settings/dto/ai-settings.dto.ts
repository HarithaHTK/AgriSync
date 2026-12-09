import { ApiProperty, ApiPropertyOptional, ApiSchema } from "@nestjs/swagger";
import { IsBoolean, ValidateIf } from "class-validator";

@ApiSchema({ name: "EffectiveAi", description: "Whether each AI feature works right now, after every switch and the server setup." })
export class EffectiveAiDto {
  @ApiProperty({ description: "Gemini is configured on this server. Without it the assistant, AI chat and briefs are off." })
  configured: boolean;

  @ApiProperty({ description: "The floating AI assistant (page-aware chat and sign-in greeting)." })
  assistant: boolean;

  @ApiProperty({ description: "Saved AI chats (the AI chat page)." })
  chat: boolean;

  @ApiProperty({ description: "AI briefs (dashboard, Market, Insights, Selling)." })
  briefs: boolean;

  @ApiProperty({ description: "The MCP server for users' own AI tools." })
  mcp: boolean;
}

@ApiSchema({ name: "AiSettings", description: "System-wide AI switches set by admins, and what they add up to." })
export class AiSettingsDto {
  @ApiProperty({ description: "Master switch: off turns every AI feature off for everyone." })
  aiEnabled: boolean;

  @ApiProperty({ description: "MCP server. Off pauses existing tokens; they work again when it's back on." })
  mcpEnabled: boolean;

  @ApiProperty({ description: "AI briefs." })
  briefsEnabled: boolean;

  @ApiProperty({ description: "AI chat. Saved chats are kept while it's off." })
  chatEnabled: boolean;

  @ApiProperty({ description: "The AI assistant." })
  assistantEnabled: boolean;

  @ApiProperty({ type: EffectiveAiDto })
  effective: EffectiveAiDto;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "When an admin last changed a switch; null if never." })
  updatedAt: string | null;

  @ApiProperty({ type: String, nullable: true, description: "Who last changed a switch; null if never or the account is gone." })
  updatedBy: string | null;
}

// Optional but never null: only a missing field skips the check (null would reach the database).
const optional = () => ValidateIf((_, v) => v !== undefined);

@ApiSchema({ name: "UpdateAiSettingsRequest", description: "Switches to change; omitted ones stay as they are." })
export class UpdateAiSettingsDto {
  @ApiPropertyOptional() @optional() @IsBoolean({ message: "aiEnabled must be true or false." }) aiEnabled?: boolean;
  @ApiPropertyOptional() @optional() @IsBoolean({ message: "mcpEnabled must be true or false." }) mcpEnabled?: boolean;
  @ApiPropertyOptional() @optional() @IsBoolean({ message: "briefsEnabled must be true or false." }) briefsEnabled?: boolean;
  @ApiPropertyOptional() @optional() @IsBoolean({ message: "chatEnabled must be true or false." }) chatEnabled?: boolean;
  @ApiPropertyOptional() @optional() @IsBoolean({ message: "assistantEnabled must be true or false." }) assistantEnabled?: boolean;
}
