// Saved AI chats (backend /api/assistant/chats): the AI chat page. Unlike the floating assistant, these chats are
// stored on the server, so a user can leave and carry on later. Mirrors the AssistantChat* schemas in docs/openapi.yaml.

export interface ChatSummary {
  id: string;
  title: string;
  /** The conversation's size in Gemini tokens after its last turn. */
  tokensUsed: number;
  /** Most tokens the chat may grow to; once reached it takes no more messages. */
  tokenLimit: number;
  limitReached: boolean;
  /** Data tabs this chat may not read (keys of ChatList.dataSources). */
  disabledSources: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "model";
  text: string;
  toolsUsed: string[];
  createdAt: string;
}

export interface Chat extends ChatSummary {
  messages: ChatMessage[];
}

/** A portal tab whose data a chat can be allowed to read (through the insights / MCP tools). */
export interface ChatDataSource {
  key: string;
  label: string;
  description: string;
  tools: string[];
  /** Turned off for every AI on the MCP server page: no chat can read it, whatever its own setting. */
  blocked: boolean;
}

export interface ChatList {
  chats: ChatSummary[];
  maxChats: number;
  tokenLimit: number;
  /** The tabs a chat can read, for this user's role (none for admins). */
  dataSources: ChatDataSource[];
}

/** The `done` event of a message stream. */
export interface ChatTurn {
  reply: string;
  toolsUsed: string[];
  tokensUsed: number;
  tokenLimit: number;
  limitReached: boolean;
}

export const CHATS_API = "/api/assistant/chats";
export const LIMIT_TEXT = "You've reached the maximum length for this chat. Start a new chat to continue.";

/** Starter questions for an empty chat: general knowledge and the user's own data. */
export const CHAT_SUGGESTIONS = [
  "What should I focus on this week?",
  "Which products are short in the market right now?",
  "How can I cut waste in my stock?",
  "How do I protect vegetables from heavy rain?",
];

/** Share of the chat's token limit used, 0–1. */
export const usage = (c: Pick<ChatSummary, "tokensUsed" | "tokenLimit">) => (c.tokenLimit > 0 ? Math.min(1, c.tokensUsed / c.tokenLimit) : 0);
