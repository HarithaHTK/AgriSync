import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Content } from "@google/genai";
import { lockRow } from "../common/lock.js";
import type { AppConfig } from "../config/configuration.js";
import type { AssistantChat, AssistantChatMessage, User } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { AssistantService } from "./assistant.service.js";
import { allowedTools, isToolBlocked, sourcesFor } from "../insights-tools/data-sources.js";
import {
  type AssistantChatDto,
  type AssistantChatListDto,
  type AssistantChatMessageDto,
  type AssistantChatSummaryDto,
  type AssistantChatTurnDto,
  MAX_CHAT_TITLE_CHARS,
  MAX_CHATS,
  type UpdateAssistantChatDto,
} from "./dto/assistant-chat.dto.js";
import { GeminiService } from "./gemini.service.js";
import type { SseSink } from "./sse.js";

export const DEFAULT_CHAT_TITLE = "New chat";
export const LIMIT_MESSAGE = "You've reached the maximum length for this chat. Start a new chat to keep going.";
const TOO_MANY = `You can have up to ${MAX_CHATS} chats. Delete one to start a new chat.`;
const NO_ANSWER = "Sorry, I couldn't come up with an answer to that. Could you rephrase it?";

/** The chat token limit: the configured cap, never above the model's input window. */
export const effectiveTokenLimit = (configured: number, inputWindow: number) =>
  Math.max(1, Math.min(Number.isFinite(configured) && configured > 0 ? configured : inputWindow, inputWindow));

/** A rough token count for text not yet sent to Gemini (about 4 characters per token). */
export const estimateTokens = (text: string) => Math.ceil(text.length / 4);

/** Where a chat stands against its token limit. */
export function chatLimit(tokensUsed: number, limit: number) {
  return { used: tokensUsed, limit, remaining: Math.max(0, limit - tokensUsed), reached: tokensUsed >= limit };
}

/** Whether a new message of this text would take the chat past its limit before Gemini even answers. */
export const wouldExceed = (tokensUsed: number, text: string, limit: number) => tokensUsed + estimateTokens(text) >= limit;

/** A chat title from the first message: one line, at most MAX_CHAT_TITLE_CHARS (60 shown before an ellipsis). */
export function titleFrom(text: string): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length <= 60 ? line : `${line.slice(0, 59).trimEnd()}…`.slice(0, MAX_CHAT_TITLE_CHARS);
}

/**
 * Saved AI chats (the portal's AI chat page): up to MAX_CHATS per user, kept in the database so a user can leave and
 * carry on later. Each turn sends the whole conversation to Gemini; when the conversation reaches the chat's token
 * limit, the chat is closed and takes no more messages, like other AI chats.
 */
@Injectable()
export class AssistantChatsService {
  private readonly configuredLimit: number;
  /** Chats with a turn being written, so one chat can't run two turns at once. */
  private readonly inFlight = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly assistant: AssistantService,
    private readonly gemini: GeminiService,
    config: ConfigService<AppConfig, true>,
  ) {
    this.configuredLimit = config.get("assistant.chatMaxTokens", { infer: true });
  }

  /** The token limit for a chat: ASSISTANT_CHAT_MAX_TOKENS, capped at the model's input window when Gemini is set up. */
  async tokenLimit(): Promise<number> {
    if (!this.gemini.enabled) return effectiveTokenLimit(this.configuredLimit, Number.MAX_SAFE_INTEGER);
    return effectiveTokenLimit(this.configuredLimit, await this.gemini.inputTokenLimit());
  }

  async list(user: User): Promise<AssistantChatListDto> {
    const [chats, limit] = await Promise.all([
      this.prisma.assistantChat.findMany({ where: { userId: user.id }, orderBy: { updatedAt: "desc" } }),
      this.tokenLimit(),
    ]);
    // blocked: turned off for every AI on the MCP server page, which a chat's own setting can't override.
    const dataSources = sourcesFor(user.role).map(({ key, label, description, tools }) => ({
      key,
      label,
      description,
      tools,
      blocked: user.aiDisabledSources.includes(key),
    }));
    return { chats: chats.map((c) => this.summary(c, limit)), maxChats: MAX_CHATS, tokenLimit: limit, dataSources };
  }

  async create(user: User, title?: string, disabledSources: string[] = []): Promise<AssistantChatDto> {
    const chat = await this.prisma.$transaction(async (tx) => {
      // Lock the user so two requests can't both pass the count check.
      await lockRow(tx, "users", user.id);
      if ((await tx.assistantChat.count({ where: { userId: user.id } })) >= MAX_CHATS) throw new ConflictException(TOO_MANY);
      return tx.assistantChat.create({
        data: { userId: user.id, title: title?.trim() || DEFAULT_CHAT_TITLE, disabledSources: unique(disabledSources) },
      });
    });
    return { ...this.summary(chat, await this.tokenLimit()), messages: [] };
  }

  async get(user: User, id: string): Promise<AssistantChatDto> {
    const chat = await this.owned(user, id, true);
    return { ...this.summary(chat, await this.tokenLimit()), messages: chat.messages.map(message) };
  }

  /** Renames a chat and/or sets which data tabs it may read. */
  async update(user: User, id: string, dto: UpdateAssistantChatDto): Promise<AssistantChatSummaryDto> {
    if (dto.title === undefined && dto.disabledSources === undefined) {
      throw new BadRequestException("Send a title or the data tabs to turn off.");
    }
    await this.owned(user, id);
    const chat = await this.prisma.assistantChat.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.disabledSources !== undefined ? { disabledSources: unique(dto.disabledSources) } : {}),
      },
    });
    return this.summary(chat, await this.tokenLimit());
  }

  async remove(user: User, id: string): Promise<void> {
    await this.owned(user, id);
    await this.prisma.assistantChat.delete({ where: { id } });
  }

  /**
   * Checks a message can be sent (call before the stream opens, so failures are normal HTTP errors): the chat is the
   * user's, it hasn't reached its limit, the message fits, and no other turn is running on it. Reserves the chat for
   * this turn; sendStream releases it.
   */
  async prepareSend(user: User, id: string, text: string): Promise<void> {
    if (!text.trim()) throw new BadRequestException("Message text can't be empty.");
    this.assistant.assertEnabled();
    const chat = await this.owned(user, id);
    const limit = await this.tokenLimit();
    if (chat.limitReachedAt) throw new ConflictException(LIMIT_MESSAGE);
    if (wouldExceed(chat.tokensUsed, text, limit)) {
      await this.prisma.assistantChat.update({ where: { id }, data: { limitReachedAt: new Date() } });
      throw new ConflictException(LIMIT_MESSAGE);
    }
    if (this.inFlight.has(id)) throw new ConflictException("The assistant is still answering in this chat. Wait for it to finish.");
    this.inFlight.add(id);
  }

  /**
   * One turn on a saved chat, streamed: saves the user's message, streams the reply (`delta`, `tool`), saves it, and
   * sends `done` (AssistantChatTurn). If the turn took the chat to its limit, a `limit` event {message} comes before
   * `done`. If the client leaves part way, whatever reply was written is still saved.
   */
  async sendStream(user: User, id: string, text: string, sink: SseSink): Promise<void> {
    try {
      const question = text.trim();
      const chat = await this.owned(user, id, true);
      const asked = await this.prisma.assistantChatMessage.create({ data: { chatId: id, role: "USER", text: question } });
      const contents: Content[] = [...chat.messages, asked].map((m) => ({
        role: m.role === "USER" ? "user" : "model",
        parts: [{ text: m.text }],
      }));

      let turn: Awaited<ReturnType<AssistantService["chatSessionTurn"]>>;
      try {
        // Tabs off for this chat (the account-wide ones are covered by the assistant's own instruction and tool list).
        const off = sourcesFor(user.role)
          .filter((s) => chat.disabledSources.includes(s.key) && !user.aiDisabledSources.includes(s.key))
          .map((s) => s.label);
        const tools = allowedTools(user.role, chat.disabledSources).filter((t) => !isToolBlocked(user, t));
        turn = await this.assistant.chatSessionTurn(user, contents, sink, { tools, off });
      } catch (e) {
        // No answer: take the question back so the chat doesn't keep an unanswered turn (the client offers it again).
        await this.prisma.assistantChatMessage.delete({ where: { id: asked.id } }).catch(() => {});
        throw e;
      }
      if (!chat.messages.length && chat.title === DEFAULT_CHAT_TITLE) {
        await this.prisma.assistantChat.update({ where: { id }, data: { title: titleFrom(question) } });
      }
      const reply = turn.reply || (turn.aborted ? "" : NO_ANSWER);
      const limit = await this.tokenLimit();
      // Gemini's count when it gave one; otherwise a rough count, so a chat can't grow past its limit unseen.
      const tokensUsed = turn.contextTokens || chat.tokensUsed + estimateTokens(question) + estimateTokens(reply);
      const state = chatLimit(tokensUsed, limit);
      await this.prisma.$transaction([
        ...(reply ? [this.prisma.assistantChatMessage.create({ data: { chatId: id, role: "MODEL", text: reply, toolsUsed: turn.toolsUsed } })] : []),
        this.prisma.assistantChat.update({
          where: { id },
          data: { tokensUsed, updatedAt: new Date(), ...(state.reached ? { limitReachedAt: new Date() } : {}) },
        }),
      ]);
      if (turn.aborted) return;
      if (!turn.reply) sink.send("delta", { text: NO_ANSWER });
      if (state.reached) sink.send("limit", { message: LIMIT_MESSAGE });
      const done: AssistantChatTurnDto = { reply, toolsUsed: turn.toolsUsed, tokensUsed, tokenLimit: limit, limitReached: state.reached };
      sink.send("done", done);
    } finally {
      this.inFlight.delete(id);
    }
  }

  /** Releases a chat reserved by prepareSend when the stream never ran. */
  release(id: string): void {
    this.inFlight.delete(id);
  }

  private async owned(user: User, id: string): Promise<AssistantChat>;
  private async owned(user: User, id: string, withMessages: true): Promise<AssistantChat & { messages: AssistantChatMessage[] }>;
  private async owned(user: User, id: string, withMessages = false) {
    const chat = await this.prisma.assistantChat.findFirst({
      where: { id, userId: user.id },
      ...(withMessages ? { include: { messages: { orderBy: { createdAt: "asc" } } } } : {}),
    });
    if (!chat) throw new NotFoundException("Chat not found.");
    return chat;
  }

  private summary(c: AssistantChat, limit: number): AssistantChatSummaryDto {
    return {
      id: c.id,
      title: c.title,
      tokensUsed: c.tokensUsed,
      tokenLimit: limit,
      limitReached: c.limitReachedAt !== null,
      disabledSources: c.disabledSources,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    };
  }
}

const unique = (keys: string[]) => [...new Set(keys)];

const message = (m: AssistantChatMessage): AssistantChatMessageDto => ({
  id: m.id,
  role: m.role === "USER" ? "user" : "model",
  text: m.text,
  toolsUsed: m.toolsUsed,
  createdAt: m.createdAt.toISOString(),
});
