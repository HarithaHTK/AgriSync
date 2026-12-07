import { ApiProperty, ApiPropertyOptional, ApiSchema } from "@nestjs/swagger";
import { IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";
import { MAX_MESSAGE_CHARS } from "./assistant.dto.js";

/** Most saved AI chats a user may have. Starting another needs one deleted first. */
export const MAX_CHATS = 5;
export const MAX_CHAT_TITLE_CHARS = 80;
export const CHAT_ROLES = ["user", "model"] as const;

// Validators run bottom-up and stop at the first failure (see app.setup.ts).

@ApiSchema({ name: "CreateAssistantChatRequest" })
export class CreateAssistantChatDto {
  @ApiPropertyOptional({ example: "Planning next season", maxLength: MAX_CHAT_TITLE_CHARS, description: "Defaults to \"New chat\"; the first message renames it." })
  @IsOptional()
  @MaxLength(MAX_CHAT_TITLE_CHARS, { message: `A chat title can be at most ${MAX_CHAT_TITLE_CHARS} characters.` })
  @IsNotEmpty({ message: "Chat title can't be empty." })
  @IsString({ message: "Chat title must be text." })
  title?: string;
}

@ApiSchema({ name: "RenameAssistantChatRequest" })
export class RenameAssistantChatDto {
  @ApiProperty({ example: "Carrot prices", maxLength: MAX_CHAT_TITLE_CHARS })
  @MaxLength(MAX_CHAT_TITLE_CHARS, { message: `A chat title can be at most ${MAX_CHAT_TITLE_CHARS} characters.` })
  @IsNotEmpty({ message: "Chat title can't be empty." })
  @IsString({ message: "Chat title must be text." })
  title: string;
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

@ApiSchema({ name: "AssistantChatList" })
export class AssistantChatListDto {
  @ApiProperty({ type: [AssistantChatSummaryDto], description: "The user's chats, most recently changed first." })
  chats: AssistantChatSummaryDto[];
  @ApiProperty({ example: MAX_CHATS, description: "Most chats a user may have; at this many, creating one answers 409." }) maxChats: number;
  @ApiProperty({ example: 200000, description: "Most tokens one chat may grow to." }) tokenLimit: number;
}

@ApiSchema({ name: "AssistantChatTurn", description: "The `done` event of a chat message stream." })
export class AssistantChatTurnDto {
  @ApiProperty({ description: "The assistant's whole reply." }) reply: string;
  @ApiProperty({ type: [String] }) toolsUsed: string[];
  @ApiProperty({ description: "The conversation's size in tokens after this turn." }) tokensUsed: number;
  @ApiProperty() tokenLimit: number;
  @ApiProperty({ description: "True when this turn used up the chat: it takes no more messages." }) limitReached: boolean;
}
