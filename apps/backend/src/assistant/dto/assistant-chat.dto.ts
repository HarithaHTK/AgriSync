import { ApiProperty, ApiPropertyOptional, ApiSchema } from "@nestjs/swagger";
import { ArrayMaxSize, IsArray, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";
import { DATA_SOURCE_KEYS } from "../../insights-tools/data-sources.js";
import { MAX_MESSAGE_CHARS } from "./assistant.dto.js";

/** Most saved AI chats a user may have. Starting another needs one deleted first. */
export const MAX_CHATS = 5;
export const MAX_CHAT_TITLE_CHARS = 80;
export const CHAT_ROLES = ["user", "model"] as const;

// Validators run bottom-up and stop at the first failure (see app.setup.ts).

const DISABLED_PROP = {
  isArray: true,
  enum: DATA_SOURCE_KEYS,
  enumName: "AssistantChatDataSourceKey",
  example: ["business"],
  description: "Data tabs this chat may not read (keys from AssistantChatList.dataSources). Empty: it may read all of them.",
};
const IsDisabledSources = (): PropertyDecorator => (target, key) => {
  // Applied bottom-up: list → size → each a known key.
  IsIn(DATA_SOURCE_KEYS, { each: true, message: `Data tabs must be among: ${DATA_SOURCE_KEYS.join(", ")}.` })(target, key);
  ArrayMaxSize(DATA_SOURCE_KEYS.length, { message: "Too many data tabs." })(target, key);
  IsArray({ message: "Data tabs must be a list." })(target, key);
};

@ApiSchema({ name: "CreateAssistantChatRequest" })
export class CreateAssistantChatDto {
  @ApiPropertyOptional({ example: "Planning next season", maxLength: MAX_CHAT_TITLE_CHARS, description: "Defaults to \"New chat\"; the first message renames it." })
  @IsOptional()
  @MaxLength(MAX_CHAT_TITLE_CHARS, { message: `A chat title can be at most ${MAX_CHAT_TITLE_CHARS} characters.` })
  @IsNotEmpty({ message: "Chat title can't be empty." })
  @IsString({ message: "Chat title must be text." })
  title?: string;

  @ApiPropertyOptional(DISABLED_PROP)
  @IsOptional()
  @IsDisabledSources()
  disabledSources?: string[];
}

@ApiSchema({ name: "UpdateAssistantChatRequest", description: "Rename a chat and/or choose which data tabs it may read. Send at least one field." })
export class UpdateAssistantChatDto {
  @ApiPropertyOptional({ example: "Carrot prices", maxLength: MAX_CHAT_TITLE_CHARS })
  @IsOptional()
  @MaxLength(MAX_CHAT_TITLE_CHARS, { message: `A chat title can be at most ${MAX_CHAT_TITLE_CHARS} characters.` })
  @IsNotEmpty({ message: "Chat title can't be empty." })
  @IsString({ message: "Chat title must be text." })
  title?: string;

  @ApiPropertyOptional(DISABLED_PROP)
  @IsOptional()
  @IsDisabledSources()
  disabledSources?: string[];
}

@ApiSchema({ name: "SendAssistantChatMessageRequest" })
export class SendAssistantChatMessageDto {
  @ApiProperty({ example: "How do I protect carrots from heavy rain?", maxLength: MAX_MESSAGE_CHARS })
  @MaxLength(MAX_MESSAGE_CHARS, { message: `A message can be at most ${MAX_MESSAGE_CHARS} characters.` })
  @IsNotEmpty({ message: "Message text can't be empty." })
  @IsString({ message: "Message text must be text." })
  text: string;
}

@ApiSchema({ name: "AssistantChatSummary", description: "A saved AI chat, without its messages." })
export class AssistantChatSummaryDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ example: "How do I protect carrots from heavy rain?" }) title: string;
  @ApiProperty({ description: "The conversation's size in Gemini tokens after its last turn." }) tokensUsed: number;
  @ApiProperty({ description: "Most tokens this chat may grow to. Once tokensUsed reaches it, the chat is closed." }) tokenLimit: number;
  @ApiProperty({ description: "True once the chat has reached its maximum length: it takes no more messages." }) limitReached: boolean;
  @ApiProperty(DISABLED_PROP) disabledSources: string[];
  @ApiProperty({ format: "date-time" }) createdAt: string;
  @ApiProperty({ format: "date-time", description: "When the chat last changed (new message or rename)." }) updatedAt: string;
}

@ApiSchema({ name: "AssistantChatMessage" })
export class AssistantChatMessageDto {
  @ApiProperty({ format: "uuid" }) id: string;
  @ApiProperty({ enum: CHAT_ROLES, description: "user: the person; model: the assistant." }) role: (typeof CHAT_ROLES)[number];
  @ApiProperty({ description: "The message (the assistant's replies use light markdown)." }) text: string;
  @ApiProperty({ type: [String], example: ["get_market_insights"], description: "Insights tools the assistant read to write this reply." })
  toolsUsed: string[];
  @ApiProperty({ format: "date-time" }) createdAt: string;
}

@ApiSchema({ name: "AssistantChat", description: "A saved AI chat with all its messages, oldest first." })
export class AssistantChatDto extends AssistantChatSummaryDto {
  @ApiProperty({ type: [AssistantChatMessageDto] }) messages: AssistantChatMessageDto[];
}

@ApiSchema({ name: "AssistantChatDataSource", description: "A portal tab whose data an AI chat can be allowed to read." })
export class AssistantChatDataSourceDto {
  @ApiProperty({ enum: DATA_SOURCE_KEYS, enumName: "AssistantChatDataSourceKey" }) key: string;
  @ApiProperty({ example: "Market" }) label: string;
  @ApiProperty({ example: "Market-wide supply and demand, open demand posts and offers for sale." }) description: string;
  @ApiProperty({ type: [String], example: ["get_market_insights"], description: "The insights (MCP) tools that read this tab's data." })
  tools: string[];
  @ApiProperty({ description: "True when the user turned this tab off for every AI on the MCP server page: no chat can read it, whatever its own setting." })
  blocked: boolean;
}

@ApiSchema({ name: "AssistantChatList" })
export class AssistantChatListDto {
  @ApiProperty({ type: [AssistantChatSummaryDto], description: "The user's chats, most recently changed first." })
  chats: AssistantChatSummaryDto[];
  @ApiProperty({ example: MAX_CHATS, description: "Most chats a user may have; at this many, creating one answers 409." }) maxChats: number;
  @ApiProperty({ example: 200000, description: "Most tokens one chat may grow to." }) tokenLimit: number;
  @ApiProperty({ type: [AssistantChatDataSourceDto], description: "The data tabs a chat can read, for this user's role (none for admins)." })
  dataSources: AssistantChatDataSourceDto[];
}

@ApiSchema({ name: "AssistantChatTurn", description: "The `done` event of a chat message stream." })
export class AssistantChatTurnDto {
  @ApiProperty({ description: "The assistant's whole reply." }) reply: string;
  @ApiProperty({ type: [String] }) toolsUsed: string[];
  @ApiProperty({ description: "The conversation's size in tokens after this turn." }) tokensUsed: number;
  @ApiProperty() tokenLimit: number;
  @ApiProperty({ description: "True when this turn used up the chat: it takes no more messages." }) limitReached: boolean;
}
