// The in-portal AI assistant (backend /api/assistant, Gemini). Chat history lives only in this browser tab's
// sessionStorage and is sent with each turn; nothing is stored on the server.

export interface AssistantMessage {
  role: "user" | "model";
  text: string;
}

export interface AssistantChatResponse {
  reply: string;
  toolsUsed: string[];
}

export interface DailyBrief {
  date: string;
  generatedAt: string;
  headline: string;
  market: string;
  business: string;
  stocks: string;
  /** Suppliers only. */
  produce?: string;
  /** The weather and flood warnings at the user's saved places. */
  weather?: string;
}

/** The Market page's brief: demand, supply, prices, what to do and a risk to watch. */
export interface MarketBrief {
  date: string;
  generatedAt: string;
  headline: string;
  demand: string;
  supply: string;
  prices: string;
  opportunities: string[];
  watch: string;
}

/** The Insights tabs that have a brief ("produce" is suppliers only). */
export type InsightsTab = "business" | "stocks" | "market" | "weather" | "produce";

/** An Insights tab's brief: three sections (fixed per tab), what to do and a risk to watch. */
export interface InsightsBrief {
  tab: InsightsTab;
  date: string;
  generatedAt: string;
  headline: string;
  sections: { key: string; label: string; text: string }[];
  actions: string[];
  watch: string;
}

/** The Selling pages that have a brief ("produce" is My produce, suppliers only). */
export type SellingPage = "stocks" | "orders" | "requests" | "produce";

/** A Selling page's brief: three sections (fixed per page), what to do and a risk to watch. */
export interface SellingBrief {
  page: SellingPage;
  date: string;
  generatedAt: string;
  headline: string;
  sections: { key: string; label: string; text: string }[];
  actions: string[];
  watch: string;
}

/** The backend accepts at most this many messages per turn. */
export const MAX_MESSAGES = 30;
export const MAX_MESSAGE_CHARS = 4000;

const CHAT_KEY = "agrisync.assistant.chat";
const GREETED_KEY = "agrisync.assistant.greeted";
const HI_KEY = "agrisync.assistant.hiDismissed";
const ASK_EVENT = "agrisync:assistant-ask";
const BRIEFS_EVENT = "agrisync:assistant-briefs";
const LANGUAGE_EVENT = "agrisync:assistant-language";

function read<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

/** This tab's conversation for a user (another user's history is never shown). */
export function loadChat(userId: string): AssistantMessage[] {
  const saved = read<{ userId: string; messages: AssistantMessage[] }>(CHAT_KEY);
  return saved?.userId === userId && Array.isArray(saved.messages) ? saved.messages : [];
}

export function saveChat(userId: string, messages: AssistantMessage[]) {
  write(CHAT_KEY, { userId, messages: messages.slice(-MAX_MESSAGES) });
}

/** Whether this user has already been greeted since signing in (in this tab). */
export const wasGreeted = (userId: string) => read<string>(GREETED_KEY) === userId;
export const markGreeted = (userId: string) => write(GREETED_KEY, userId);

/** Whether this user closed the "Hi" bubble by the chat button since signing in (in this tab). */
export const wasHiDismissed = (userId: string) => read<string>(HI_KEY) === userId;
export const dismissHi = (userId: string) => write(HI_KEY, userId);

/** Forgets the conversation, the greeting and the closed "Hi" bubble, so the next sign-in starts fresh. */
export function resetAssistant() {
  write(CHAT_KEY, null);
  write(GREETED_KEY, null);
  write(HI_KEY, null);
}

/** Opens the assistant and asks it something, from anywhere on the page (e.g. the daily brief's "Ask more"). */
export function askAssistant(question: string) {
  window.dispatchEvent(new CustomEvent<string>(ASK_EVENT, { detail: question }));
}

export function onAskAssistant(handler: (question: string) => void): () => void {
  const listener = (e: Event) => handler((e as CustomEvent<string>).detail);
  window.addEventListener(ASK_EVENT, listener);
  return () => window.removeEventListener(ASK_EVENT, listener);
}

/** Tells brief cards on the open page that the user turned AI briefs on or off (saved on their account). */
export function briefsChanged(on: boolean) {
  window.dispatchEvent(new CustomEvent<boolean>(BRIEFS_EVENT, { detail: on }));
}

export function onBriefsChanged(handler: (on: boolean) => void): () => void {
  const listener = (e: Event) => handler((e as CustomEvent<boolean>).detail);
  window.addEventListener(BRIEFS_EVENT, listener);
  return () => window.removeEventListener(BRIEFS_EVENT, listener);
}

/** Tells brief cards on the open page that the user picked another AI answer language (saved on their account). */
export function aiLanguageChanged() {
  window.dispatchEvent(new Event(LANGUAGE_EVENT));
}

export function onAiLanguageChanged(handler: () => void): () => void {
  window.addEventListener(LANGUAGE_EVENT, handler);
  return () => window.removeEventListener(LANGUAGE_EVENT, handler);
}

/** Starter questions that fit the page the user has open. */
export function suggestionsFor(path: string): string[] {
  const sub = path.split("/").slice(2).join("/");
  if (sub.startsWith("insights/market") || sub === "market" || sub === "feed")
    return ["Which products are short right now?", "Where are prices highest this week?", "What's the 8-week outlook?"];
  if (sub.startsWith("orders")) return ["What should I deliver first?", "Which orders still need stock?", "What are my margins on open orders?"];
  if (sub === "requests") return ["Which requests need my reply?", "What's still pending?", "Why were requests turned down?"];
  if (sub === "my-produce") return ["What harvests are coming?", "How much is still unsold?", "Are any crops at risk?"];
  if (sub === "produce") return ["What's expiring soon?", "What do I have on the market?", "What should I sell first?"];
  if (sub.startsWith("insights/business"))
    return ["How is my profit looking?", "Where am I losing money?", "Summarise my open orders"];
  if (sub.startsWith("insights/stocks"))
    return ["What's expiring soon?", "Which products waste the most?", "How much stock do I have?"];
  if (sub.startsWith("insights/produce"))
    return ["What's coming to harvest soon?", "How much of my harvest is still unsold?", "Which crops are at risk?"];
  if (sub.startsWith("insights/weather") || sub === "locations")
    return ["Will it rain at my places this week?", "Any flood warnings near me?"];
  if (sub === "") return ["Give me today's highlights", "What should I focus on today?", "What can you help with?"];
  return ["What is this page for?", "What can you help with?"];
}
