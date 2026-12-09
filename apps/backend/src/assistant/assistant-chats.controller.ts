import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Req, Res, UseGuards } from "@nestjs/common";
import { RequireAi } from "../ai-settings/ai-feature.guard.js";
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import type { Request, Response } from "express";
import { AuthGuard, CurrentUser } from "../auth/auth.guard.js";
import { SESSION_COOKIE } from "../auth/auth.service.js";
import type { User } from "../generated/prisma/client.js";
import { AssistantChatsService } from "./assistant-chats.service.js";
import {
  AssistantChatDto,
  AssistantChatListDto,
  AssistantChatSummaryDto,
  CreateAssistantChatDto,
  MAX_CHATS,
  UpdateAssistantChatDto,
  SendAssistantChatMessageDto,
} from "./dto/assistant-chat.dto.js";
import { streamSse } from "./sse.js";

const NOT_FOUND = { description: "No such chat of yours." };
const SEND_EVENTS =
  "Server-Sent Events (text/event-stream). Each event has a name and a JSON `data` line. Checks (sign-in, input, " +
  "chat, limit, assistant set up) answer with normal HTTP errors before the stream opens; a failure after that is " +
  "sent as `error` {message} and ends the stream (the message isn't kept, so it can be sent again). Lines starting " +
  "with `:` are keep-alive comments. Events: `delta` {text} — the next piece of the reply; `tool` {name} — the " +
  "assistant is reading that data tool; `limit` {message} — this turn used up the chat, which now takes no more " +
  "messages; `done` — AssistantChatTurn, last event. If the client leaves part way, the reply so far is still saved.";

/**
 * Saved AI chats for the portal's AI chat page: up to 5 per user, kept on the server so they can be continued later.
 * Each chat has a token limit; once reached, the chat is closed and a new one has to be started.
 */
@ApiTags("assistant-chats")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@RequireAi("chat") // above UseGuards(AuthGuard), so sign-in is checked first
@UseGuards(AuthGuard)
@Controller("assistant/chats")
export class AssistantChatsController {
  constructor(private readonly chats: AssistantChatsService) {}

  @Get()
  @ApiOperation({ summary: "My saved AI chats", description: "Most recently changed first, with the most chats allowed and the token limit per chat." })
  @ApiOkResponse({ type: AssistantChatListDto })
  list(@CurrentUser() user: User): Promise<AssistantChatListDto> {
    return this.chats.list(user);
  }

  @Post()
  @ApiOperation({ summary: "Start a new AI chat", description: `At most ${MAX_CHATS} chats per user: delete one to start another.` })
  @ApiCreatedResponse({ type: AssistantChatDto })
  @ApiBadRequestResponse({ description: "Invalid title or data tabs." })
  @ApiConflictResponse({ description: `You already have ${MAX_CHATS} chats.` })
  create(@CurrentUser() user: User, @Body() dto: CreateAssistantChatDto): Promise<AssistantChatDto> {
    return this.chats.create(user, dto.title, dto.disabledSources);
  }

  @Get(":id")
  @ApiOperation({ summary: "One AI chat with its messages" })
  @ApiOkResponse({ type: AssistantChatDto })
  @ApiNotFoundResponse(NOT_FOUND)
  get(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string): Promise<AssistantChatDto> {
    return this.chats.get(user, id);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Rename an AI chat, or choose which data tabs it may read" })
  @ApiOkResponse({ type: AssistantChatSummaryDto })
  @ApiBadRequestResponse({ description: "Invalid title or data tabs, or neither sent." })
  @ApiNotFoundResponse(NOT_FOUND)
  update(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateAssistantChatDto): Promise<AssistantChatSummaryDto> {
    return this.chats.update(user, id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Delete an AI chat and its messages" })
  @ApiNoContentResponse()
  @ApiNotFoundResponse(NOT_FOUND)
  async remove(@CurrentUser() user: User, @Param("id", ParseUUIDPipe) id: string): Promise<void> {
    await this.chats.remove(user, id);
  }
}

/**
 * Sending a message in a saved AI chat, streamed. Its own class only for the "assistant-stream" tag, which groups the
 * Server-Sent Events endpoints (code generators such as the mobile app's can't model them).
 */
@ApiTags("assistant-stream")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@RequireAi("chat") // above UseGuards(AuthGuard), so sign-in is checked first
@UseGuards(AuthGuard)
@Controller("assistant/chats")
export class AssistantChatStreamController {
  constructor(private readonly chats: AssistantChatsService) {}

  @Post(":id/messages/stream")
  @HttpCode(200)
  @ApiOperation({ summary: "Send a message in an AI chat; the reply is streamed as it's written", description: SEND_EVENTS })
  @ApiProduces("text/event-stream")
  @ApiOkResponse({ description: "The event stream." })
  @ApiBadRequestResponse({ description: "Invalid message." })
  @ApiNotFoundResponse(NOT_FOUND)
  @ApiConflictResponse({ description: "The chat has reached its maximum length, or the assistant is still answering in it." })
  @ApiServiceUnavailableResponse({ description: "The AI assistant isn't set up on this server (no Gemini configuration)." })
  async send(
    @CurrentUser() user: User,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: SendAssistantChatMessageDto,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    await this.chats.prepareSend(user, id, dto.text);
    try {
      await streamSse(req, res, (sink) => this.chats.sendStream(user, id, dto.text, sink));
    } finally {
      this.chats.release(id);
    }
  }
}
