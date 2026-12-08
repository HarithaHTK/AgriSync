import { BadGatewayException, ForbiddenException, HttpException, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  FunctionCallingConfigMode,
  type Content,
  type FunctionCall,
  type FunctionDeclaration,
  type GenerateContentConfig,
  type GenerateContentResponseUsageMetadata,
  type Part,
} from "@google/genai";
import type { ClientType } from "../auth/dto/auth.dto.js";
import type { AppConfig } from "../config/configuration.js";
import type { User } from "../generated/prisma/client.js";
import { INSIGHTS_TOOLS, toolJsonSchema, VIEW_HELP, type InsightsToolName } from "../insights-tools/insights-tools.js";
import { accountOff, isToolBlocked } from "../insights-tools/data-sources.js";
import { InsightsToolsService } from "../insights-tools/insights-tools.service.js";
import type {
  AssistantMessageDto,
  DailyBriefDto,
  InsightsBriefDto,
  InsightsBriefTab,
  MarketBriefDto,
  SellingBriefDto,
  SellingBriefPage,
} from "./dto/assistant.dto.js";
import { GeminiService } from "./gemini.service.js";
import { describeMobileApp } from "./mobile-app.js";
import { pageContext, type PageContext } from "./page-context.js";
import { parsePartialJson } from "./partial-json.js";
import type { SseSink } from "./sse.js";

/** Most function-calling rounds per chat turn before the assistant has to answer with what it has. */
const MAX_TOOL_ROUNDS = 5;
/** Tool results larger than this are cut before going to the model, to bound cost. */
const MAX_TOOL_CHARS = 60_000;
const TIME_ZONE = "Asia/Colombo";
/** A brief written this recently is returned as is even when a new one is asked for. */
const REFRESH_MIN_MS = 30_000;
const TOOL_OFF = "The user turned off this data for this chat.";
const NO_ANSWER = "Sorry, I couldn't come up with an answer to that. Could you rephrase it?";

const ROLE_HELP: Record<User["role"], string> = {
  BUYER: "a buyer (a business that buys produce, keeps stock and can sell it on)",
  SELLER: "a seller (a trader who buys and sells produce)",
  SUPPLIER: "a supplier (a producer or grower who supplies produce)",
  ADMIN: "an administrator of AgriSync (manages users and system health; has no trading data)",
};

/** The languages AI answers can be written in (User.aiLanguage), as the model should read them. */
export const LANGUAGE_NAMES: Record<User["aiLanguage"], string> = {
  EN: "English",
  SI: "Sinhala (සිංහල)",
  TA: "Tamil (தமிழ்)",
};

/** The system-instruction line that makes every answer come in the user's chosen language. */
export function languageInstruction(lang: User["aiLanguage"]): string {
  const name = LANGUAGE_NAMES[lang] ?? LANGUAGE_NAMES.EN;
  return (
    `Always write your answer in ${name}${lang === "EN" ? "" : ", in its own script"}, whatever language the user ` +
    "writes in and whatever language the data or earlier messages are in. Keep product names, numbers, units, dates " +
    "and LKR amounts clear; leave a term in English only where translating it would confuse."
  );
}

/** Today's date in Sri Lanka, e.g. "Sunday, 6 December 2026". */
export function today(now = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
}

const dayKey = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(now);

/** The page part of the system instruction. */
export function describePage(page: PageContext | null): string {
  if (!page) return "The user is on a page the assistant doesn't know about.";
  const params = Object.entries(page.params).map(([k, v]) => `${k}=${v}`).join(", ");
  return (
    `The user is viewing the "${page.title}" page${params ? ` (${params})` : ""}: ${page.description}` +
    (page.tools.length ? ` Data for this page comes from: ${page.tools.join(", ")}.` : "")
  );
}

const truncate = (data: unknown) => {
  const text = JSON.stringify(data) ?? "null";
  return text.length <= MAX_TOOL_CHARS ? data : { truncated: true, json: `${text.slice(0, MAX_TOOL_CHARS)}…` };
};

const BRIEF_SCHEMA = {
  type: "object",
  properties: {
    headline: { type: "string", description: "One short sentence: the single most important thing today." },
    market: { type: "string", description: "1–2 sentences on the market: products short or oversupplied, price ranges." },
    business: { type: "string", description: "1–2 sentences on money: stock value, revenue, profit, orders." },
    stocks: { type: "string", description: "1–2 sentences on stock: what is running low, expiring soon or wasted." },
    weather: {
      type: "string",
      description:
        "1–2 sentences on the weather at my places: rain, heat or floods ahead that could affect my business, naming " +
        "places and days. If I have no saved places, say so and suggest adding one.",
    },
  },
  required: ["headline", "market", "business", "stocks", "weather"],
} as const;

/** A supplier's daily brief: the same, plus their produce (in the order their dashboard shows it). */
const SUPPLIER_BRIEF_SCHEMA = {
  type: "object",
  properties: {
    headline: BRIEF_SCHEMA.properties.headline,
    market: BRIEF_SCHEMA.properties.market,
    produce: { type: "string", description: "1–2 sentences on my produce: harvests coming, how much is sold ahead, crops at risk." },
    business: BRIEF_SCHEMA.properties.business,
    stocks: BRIEF_SCHEMA.properties.stocks,
    weather: BRIEF_SCHEMA.properties.weather,
  },
  required: ["headline", "market", "produce", "business", "stocks", "weather"],
} as const;

const MARKET_BRIEF_SCHEMA = {
  type: "object",
  properties: {
    headline: { type: "string", description: "One short sentence: the biggest thing happening in the market right now." },
    demand: { type: "string", description: "2–3 sentences: what is needed most, by product, with quantities still needed and due dates." },
    supply: { type: "string", description: "2–3 sentences: what is for sale now and what harvests are coming, by product, with quantities." },
    prices: { type: "string", description: "1–2 sentences: asking prices per unit in LKR for the main products, and the range where useful." },
    opportunities: {
      type: "array",
      items: { type: "string" },
      minItems: 2,
      maxItems: 4,
      description: "2–4 short, specific actions for this user on the Market page, given their role.",
    },
    watch: { type: "string", description: "One sentence on a risk to watch: a shortage, oversupply, expiring offers or price swings." },
  },
  required: ["headline", "demand", "supply", "prices", "opportunities", "watch"],
} as const;

/** How each role uses the market, so the market brief's advice fits the reader. */
const MARKET_ROLE_FOCUS: Record<User["role"], string> = {
  SELLER: "As a seller, focus on buyer demand they could fill and on stock or produce they could buy to fill it.",
  SUPPLIER: "As a supplier (producer), focus on what buyers and sellers need that they could grow or supply, and how their prices compare.",
  BUYER: "As a buyer, focus on what is available to buy for their needs, at what prices, and whether anything is short.",
  ADMIN: "",
};

type Role = Exclude<User["role"], "ADMIN">;

/** What a section brief (an Insights tab or a Selling page) reads (only MCP tools) and how it's laid out. */
interface SectionBriefConfig {
  title: string;
  /** Tools to run, with their input, exactly as an AI would call them over MCP. */
  tools: { name: InsightsToolName; args?: Record<string, unknown> }[];
  /** What the data is, for the prompt. */
  about: string;
  /** Three sections, in order. */
  sections: { key: string; label: string; description: string }[];
  /** How each role uses this tab, so the actions fit the reader. */
  focus: Record<Role, string>;
}

const INSIGHTS_BRIEFS: Record<InsightsBriefTab, SectionBriefConfig> = {
  business: {
    title: "business",
    tools: [{ name: "get_business_finance" }],
    about:
      "my business finance: what I paid for each stock lot, what is in stock, used, on the market, sold or wasted, " +
      "market revenue and profit, what incoming supplies will cost, and (for sellers and suppliers) my orders",
    sections: [
      { key: "stock", label: "Money in stock", description: "2–3 sentences: what the stock on hand is worth and which products hold the most money." },
      { key: "sales", label: "Sales & profit", description: "2–3 sentences: revenue, cost and profit or margin, by product where useful, and what open orders are worth." },
      { key: "costs", label: "Losses & costs ahead", description: "2–3 sentences: money lost to waste, still to pay, and what incoming supplies will cost." },
    ],
    focus: {
      BUYER: "As a buyer, focus on what their stock costs, waste losses, and what they earn selling surplus on the market.",
      SELLER: "As a seller, focus on margins from their orders, which products earn most, and stock money tied up or wasted.",
      SUPPLIER: "As a supplier (producer), focus on what their orders earn, which products pay best, and unsold or wasted produce.",
    },
  },
  stocks: {
    title: "stock",
    tools: [{ name: "get_stock_insights" }, { name: "list_stock_lots", args: { view: "IN_STOCK" } }],
    about:
      "my stock: per product lots received, in stock, used, discarded, expired, waste % and average shelf life, " +
      "and my lots in stock now with quantities, quality and expiry dates",
    sections: [
      { key: "inStock", label: "In stock", description: "2–3 sentences: what is in stock now by product, with quantities and units." },
      { key: "attention", label: "Needs attention", description: "2–3 sentences: lots expiring soon (with dates), low stock or poor quality." },
      { key: "waste", label: "Waste & shelf life", description: "2–3 sentences: which products waste most (%), and how long products last." },
    ],
    focus: {
      BUYER: "As a buyer, focus on using stock before it expires, reordering what runs low, and selling surplus on the market.",
      SELLER: "As a seller, focus on selling stock before it expires, putting surplus on the market, and restocking what sells.",
      SUPPLIER: "As a supplier (producer), focus on selling produce before it spoils, offering surplus on the market, and cutting waste.",
    },
  },
  market: {
    title: "market insights",
    tools: [{ name: "get_market_insights" }],
    about:
      "market-wide supply and demand per product: needed vs arranged, for sale, coming from producers, price range, " +
      "balance and status (SHORT, COVERED_LATER, COVERED, NO_DEMAND), and an 8-week outlook",
    sections: [
      { key: "short", label: "Short", description: "2–3 sentences: products where demand is not covered, by how much (with units), and their price ranges in LKR." },
      { key: "covered", label: "Covered & oversupplied", description: "2–3 sentences: products that are covered, covered later or have more supply than demand." },
      { key: "outlook", label: "8-week outlook", description: "2–3 sentences: how supply and demand move over the coming weeks, and any gaps ahead." },
    ],
    focus: {
      BUYER: "As a buyer, focus on securing products that are short, and on where prices or supply make buying ahead sensible.",
      SELLER: "As a seller, focus on short products they could source and sell, and oversupplied ones to avoid stocking.",
      SUPPLIER: "As a supplier (producer), focus on what to grow or harvest for the gaps ahead, and oversupplied products to avoid.",
    },
  },
  produce: {
    title: "produce",
    tools: [
      { name: "list_my_produce_plans" },
      { name: "get_weather", args: { view: "mine" } },
      { name: "get_flood_warnings", args: { view: "mine" } },
    ],
    about:
      "my produce plans (crop status, planting and harvest dates, expected and harvested quantity, how much buyers " +
      "committed to, crops at risk, and their offers on the market), and the weather at my saved places (current " +
      "conditions and a 10-day forecast) with river flood warnings near them",
    sections: [
      { key: "pipeline", label: "Growing & harvests ahead", description: "2–3 sentences: what's growing by product and status, and what comes to harvest over the next weeks, with dates and expected quantities." },
      { key: "sold", label: "Sold ahead", description: "2–3 sentences: how much of the coming harvest is committed to buyers, what's still uncommitted, and what's on the market, by product." },
      { key: "results", label: "Yields & risks", description: "2–3 sentences: harvested quantities against what was expected, failed or short crops and the deals they affect, and weather or flood threats (naming places and days)." },
    ],
    focus: {
      BUYER: "",
      SELLER: "",
      SUPPLIER:
        "As a supplier (producer), focus on selling uncommitted harvests ahead of time, improving yields, handling crops " +
        "at risk, and planning harvests and crop protection around the weather.",
    },
  },
  weather: {
    title: "weather",
    tools: [
      { name: "get_weather", args: { view: "mine" } },
      { name: "get_flood_warnings", args: { view: "mine" } },
    ],
    about: "the weather at my saved places (current conditions and a 10-day forecast) and river flood warnings near them",
    sections: [
      { key: "now", label: "Now", description: "2–3 sentences: current conditions at my places, naming them." },
      { key: "forecast", label: "Next 10 days", description: "2–3 sentences: rain, heat or wind ahead, with days and places." },
      { key: "floods", label: "Floods", description: "2–3 sentences: flood warnings near my places, or that there are none (or flood data isn't available)." },
    ],
    focus: {
      BUYER: "As a buyer, focus on how the weather could affect deliveries, storage and the supply of produce they need.",
      SELLER: "As a seller, focus on how the weather could affect transport, stock storage and supply from producers.",
      SUPPLIER: "As a supplier (producer), focus on harvesting, protecting crops and produce, and getting produce to market.",
    },
  },
};

/** What each Selling page's brief reads (only the MCP selling and insights tools) and how it's laid out. */
const SELLING_BRIEFS: Record<SellingBriefPage, SectionBriefConfig & { page: string }> = {
  stocks: {
    title: "stock and selling",
    page: "produce",
    tools: [{ name: "list_stock_lots", args: { view: "IN_STOCK" } }, { name: "get_stock_insights" }, { name: "list_my_offers" }],
    about:
      "my stock lots in stock now (quantities, quality, expiry), how each product's stock behaved (waste %, shelf life), " +
      "and my own stock and produce on the market (available, taken, price, requests waiting for my reply)",
    sections: [
      { key: "inStock", label: "In stock", description: "2–3 sentences: what is in stock now by product, with quantities and units, and what it's worth where known." },
      { key: "onMarket", label: "On the market", description: "2–3 sentences: what I have for sale, how much is taken or still available, prices in LKR, and requests waiting for my reply." },
      { key: "attention", label: "Sell or use soon", description: "2–3 sentences: lots expiring soon (with dates), products that waste most (%), and stock not yet on the market." },
    ],
    focus: {
      BUYER: "As a buyer, focus on using stock before it expires and putting surplus up for sale before it spoils.",
      SELLER: "As a seller, focus on assigning stock to orders, selling surplus on the market before it expires, and answering requests.",
      SUPPLIER: "As a supplier (producer), focus on selling harvested stock before it spoils and answering requests on their produce.",
    },
  },
  orders: {
    title: "orders",
    page: "orders",
    tools: [{ name: "list_my_orders" }],
    about:
      "my orders to fill and deliver (on the market and off it): product, quantity, price, delivery date, status, who " +
      "it's for, how much is assigned, in hand or still to source, revenue, cost and margin, with totals",
    sections: [
      { key: "due", label: "To deliver", description: "2–3 sentences: open orders by delivery date (soonest first), naming products, quantities and who they're for." },
      { key: "sourcing", label: "Still to source", description: "2–3 sentences: how much of each open order is assigned, in hand or still to source, crops at risk, and requests waiting for my reply." },
      { key: "money", label: "Revenue & margin", description: "2–3 sentences: what open orders are worth, revenue and margin so far, and orders with thin or unknown margins." },
    ],
    focus: {
      BUYER: "As a buyer, these are orders for extra stock they sold; focus on delivering on time from their stock.",
      SELLER: "As a seller, focus on sourcing what's still missing before delivery dates, delivering on time, and margins.",
      SUPPLIER: "As a supplier (producer), focus on delivering on time from their harvest or stock, and crops at risk of falling short.",
    },
  },
  requests: {
    title: "requests",
    page: "requests",
    tools: [{ name: "list_my_requests" }],
    about:
      "my requests, selling and buying, on the market and off it with my traders, and others' requests waiting for my " +
      "reply: product, quantity, price, date, who with and status, with totals",
    sections: [
      { key: "reply", label: "Needs your reply", description: "2–3 sentences: requests waiting for my decision, naming who, products, quantities and prices, and any warnings." },
      { key: "selling", label: "Selling", description: "2–3 sentences: my selling requests: pending, accepted or turned down (with reasons), by product." },
      { key: "buying", label: "Buying", description: "2–3 sentences: my buying requests: pending, accepted or turned down (with reasons), by product." },
    ],
    focus: {
      BUYER: "As a buyer, focus on answering requests on their demands, chasing pending ones, and selling surplus stock.",
      SELLER: "As a seller, focus on answering requests on their orders and offers, following up pending ones, and retrying rejected ones.",
      SUPPLIER: "As a supplier (producer), focus on answering requests on their produce, following up pending ones, and retrying rejected ones.",
    },
  },
  produce: {
    title: "produce",
    page: "my-produce",
    tools: [
      { name: "list_my_produce_plans" },
      { name: "list_my_offers" },
      { name: "get_weather", args: { view: "mine" } },
      { name: "get_flood_warnings", args: { view: "mine" } },
    ],
    about:
      "my produce plans (crop status, harvest dates, expected and harvested quantity, how much buyers committed to, " +
      "crops at risk), my own stock and produce on the market, and the weather at my saved places (current " +
      "conditions and a 10-day forecast) and river flood warnings near them",
    sections: [
      { key: "harvests", label: "Harvests ahead", description: "2–3 sentences: crops still to harvest, with status, dates and expected quantities, and the weather expected around those harvest dates at my places." },
      { key: "committed", label: "Sold ahead", description: "2–3 sentences: how much of each crop buyers have committed to, what's still uncommitted, and offers on the market." },
      { key: "risks", label: "At risk", description: "2–3 sentences: failed or short crops and the deals they affect, weather or flood threats to crops or harvests (naming places and days), or crops not yet offered on the market." },
    ],
    focus: {
      BUYER: "",
      SELLER: "",
      SUPPLIER:
        "As a supplier (producer), focus on selling uncommitted harvests ahead of time, handling crops at risk, and " +
        "planning harvests, crop protection and deliveries around the weather.",
    },
  },
};

type Brief = { kind: string; day: string; at: number; data: unknown };
/** A finished (or, if `aborted`, cut-off) chat turn: the reply, the tools read, and the conversation's size after it. */
export type ChatTurn = { reply: string; toolsUsed: string[]; contextTokens: number; aborted: boolean };
type GenerateRequest = { contents: Content[]; config: GenerateContentConfig };

/** One kind of brief: how to ask Gemini for it and how to read its JSON. Shared by the plain and streaming endpoints. */
export interface BriefJob<T> {
  /** Cache key part, e.g. "daily" or "insights-stocks". */
  kind: string;
  /** For errors, e.g. "the market brief". */
  name: string;
  /** Runs the brief's tools (as the user) and builds the Gemini request. */
  request: () => Promise<GenerateRequest>;
  /** The brief from Gemini's JSON, whole or still being written (missing fields become "" or []). */
  toDto: (parsed: Record<string, unknown>) => T;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown) => (typeof v === "string" ? v : "");
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 4) : []);
const stamp = () => ({ date: today(), generatedAt: new Date().toISOString() });
const userTurn = (text: string): Content[] => [{ role: "user", parts: [{ text }] }];
/** A brief's request, ending with the language to write it in (JSON output tends to drift to English otherwise). */
const briefTurn = (user: User, text: string): Content[] =>
  userTurn(`${text}\n\nWrite every text value of the JSON in ${LANGUAGE_NAMES[user.aiLanguage] ?? LANGUAGE_NAMES.EN}.`);

/**
 * The in-portal AI assistant on Gemini: page-aware chat with the read-only insights tools, a sign-in greeting, and the
 * dashboard's daily brief. Tools run as the signed-in user through InsightsToolsService, exactly like the MCP server.
 */
@Injectable()
export class AssistantService {
  private readonly logger = new Logger(AssistantService.name);
  /** Briefs per kind ("daily", "market", "insights-<tab>", "selling-<page>") and user, reused for a while to bound cost. */
  private readonly briefs = new Map<string, Brief>();
  private readonly briefsInFlight = new Map<string, Promise<unknown>>();
  private readonly briefTtlMs: number;

  constructor(
    private readonly gemini: GeminiService,
    private readonly tools: InsightsToolsService,
    config: ConfigService<AppConfig, true>,
  ) {
    this.briefTtlMs = config.get("assistant.briefCacheMinutes", { infer: true }) * 60_000;
  }

  get enabled(): boolean {
    return this.gemini.enabled;
  }

  /** Throws 503 when the assistant isn't configured. */
  assertEnabled(): void {
    this.gemini.assertEnabled();
  }

  /** One chat turn: the conversation so far (ending with the user's message) → the assistant's reply. */
  async chat(user: User, messages: AssistantMessageDto[], path?: string, client?: ClientType): Promise<{ reply: string; toolsUsed: string[] }> {
    const declarations = this.declarations(user);
    const config: GenerateContentConfig = {
      systemInstruction: this.chatInstruction(user, path, client),
      ...(declarations.length ? { tools: [{ functionDeclarations: declarations }] } : {}),
    };
    const contents: Content[] = messages.map((m) => ({ role: m.role, parts: [{ text: m.text }] }));
    const toolsUsed = new Set<string>();

    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
      const last = round === MAX_TOOL_ROUNDS;
      const res = await this.generate({
        contents,
        // Out of rounds: answer from what has been read so far.
        config: last && declarations.length ? { ...config, toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.NONE } } } : config,
      });
      const calls = res.functionCalls ?? [];
      if (!calls.length || last) {
        const reply = res.text?.trim();
        return { reply: reply || NO_ANSWER, toolsUsed: [...toolsUsed] };
      }
      // Keep the model's turn as-is (it carries thought signatures the next call needs).
      const modelTurn = res.candidates?.[0]?.content ?? { role: "model", parts: calls.map((functionCall) => ({ functionCall })) };
      contents.push(modelTurn);
      const parts: Part[] = await Promise.all(
        calls.map(async (call) => {
          const name = call.name ?? "";
          toolsUsed.add(name);
          const outcome = await this.tools.run(user, name, call.args ?? {});
          const response = outcome.ok ? { output: truncate(outcome.data) } : { error: outcome.error };
          return { functionResponse: { id: call.id, name, response } };
        }),
      );
      contents.push({ role: "user", parts });
    }
    throw new BadGatewayException("The AI assistant couldn't answer right now.");
  }

  /** A short, friendly greeting after sign-in that offers help. Falls back to a fixed line if Gemini fails. */
  async greeting(user: User, path?: string): Promise<{ greeting: string }> {
    const page = pageContext(path);
    const fallback = `Hi ${user.firstName}! 👋 I'm your AgriSync assistant. Need help with anything${page ? ` on ${page.title}` : ""} today?`;
    try {
      const res = await this.gemini.ai.models.generateContent({
        model: this.gemini.model,
        contents: [{ role: "user", parts: [{ text: "I just signed in. Greet me." }] }],
        config: {
          systemInstruction:
            `${this.systemInstruction(user, page)}\n\nWrite a warm greeting of at most two short sentences: greet ` +
            `${user.firstName} by first name (suit the time of day in Sri Lanka), and ask whether they need help, ` +
            "mentioning one thing you can help with on this page. No markdown, no lists, at most one emoji.",
          temperature: 0.9,
        },
      });
      return { greeting: res.text?.trim() || fallback };
    } catch (e) {
      if (e instanceof HttpException) throw e;
      this.logger.warn(`Greeting fell back to the template: ${e instanceof Error ? e.message : String(e)}`);
      return { greeting: fallback };
    }
  }

  /** One chat turn, streamed: `delta` events with the reply's text as it's written, a `tool` event for each data
   * tool it reads, then `done` with the whole reply. Stops when the client disconnects. */
  async chatStream(user: User, messages: AssistantMessageDto[], path: string | undefined, sink: SseSink, client?: ClientType): Promise<void> {
    this.gemini.assertEnabled();
    const contents: Content[] = messages.map((m) => ({ role: m.role, parts: [{ text: m.text }] }));
    const turn = await this.runChatStream(user, contents, this.chatInstruction(user, path, client), sink);
    if (turn.aborted) return;
    if (!turn.reply) sink.send("delta", { text: NO_ANSWER });
    sink.send("done", { reply: turn.reply || NO_ANSWER, toolsUsed: turn.toolsUsed });
  }

  /**
   * One streamed chat turn on a saved AI chat's history (the AI chat page): like chatStream, but the assistant also
   * answers general questions from its own knowledge, and there's no page. Sends `delta` and `tool` events only; the
   * caller sends `done`. `aborted`: the client left before the reply finished (`reply` is what was written so far).
   * `access.tools`: the only data tools it may call (the chat's settings); `access.off`: the tabs turned off, by name.
   */
  chatSessionTurn(user: User, contents: Content[], sink: SseSink, access?: { tools: string[]; off: string[] }): Promise<ChatTurn> {
    this.gemini.assertEnabled();
    const instruction = this.systemInstruction(user, null, "chat");
    const off = access?.off.length
      ? `\nThe user turned off your access to their ${access.off.join(", ")} data for this chat. If they ask about it, say ` +
        "access is off for this chat and they can turn it on with the settings (gear) icon in the chat list; don't guess their numbers."
      : "";
    return this.runChatStream(user, contents, instruction + off, sink, access?.tools);
  }

  /**
   * The chat loop shared by the widget and the AI chat page: streams Gemini's reply as `delta` events, runs the data
   * tools it asks for (a `tool` event each, at most MAX_TOOL_ROUNDS rounds), and returns the whole reply with the
   * conversation's size in tokens after it. `aborted` when the client disconnected part way. `allowed`: the only
   * tools it may call (all of the user's when missing); any other call is refused without running.
   */
  private async runChatStream(user: User, contents: Content[], systemInstruction: string, sink: SseSink, allowed?: string[]): Promise<ChatTurn> {
    const declarations = this.declarations(user).filter((d) => !allowed || allowed.includes(d.name ?? ""));
    const mayCall = (name: string) => declarations.some((d) => d.name === name);
    const config: GenerateContentConfig = {
      systemInstruction,
      ...(declarations.length ? { tools: [{ functionDeclarations: declarations }] } : {}),
      abortSignal: sink.signal,
    };
    contents = [...contents];
    const toolsUsed = new Set<string>();
    let reply = "";
    let contextTokens = 0;
    const result = (aborted = false): ChatTurn => ({ reply: reply.trim(), toolsUsed: [...toolsUsed], contextTokens, aborted });

    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
      const last = round === MAX_TOOL_ROUNDS;
      const parts: Part[] = [];
      const calls: FunctionCall[] = [];
      // Text from an earlier round (e.g. "Let me check.") is kept: start the new text on its own paragraph.
      let separator = reply ? "\n\n" : "";
      for await (const part of this.stream(
        {
          contents,
          config: last && declarations.length ? { ...config, toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.NONE } } } : config,
        },
        (usage) => {
          // The prompt (whole history, tool data included) plus this reply: what the next turn starts from.
          contextTokens = (usage.promptTokenCount ?? 0) + (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0);
        },
      )) {
        parts.push(part);
        if (part.functionCall) calls.push(part.functionCall);
        else if (part.text && !part.thought) {
          const text = separator + part.text;
          separator = "";
          reply += text;
          sink.send("delta", { text });
        }
      }
      if (sink.signal.aborted) return result(true);
      if (!calls.length || last) return result();
      // Keep the model's turn as-is, all parts in order (they carry thought signatures the next call needs).
      contents.push({ role: "model", parts });
      const responses: Part[] = await Promise.all(
        calls.map(async (call) => {
          const name = call.name ?? "";
          // Only tools offered this turn run: a tab the user turned off is never read, even if the model asks.
          if (!mayCall(name)) return { functionResponse: { id: call.id, name, response: { error: TOOL_OFF } } };
          toolsUsed.add(name);
          sink.send("tool", { name });
          const outcome = await this.tools.run(user, name, call.args ?? {});
          const response = outcome.ok ? { output: truncate(outcome.data) } : { error: outcome.error };
          return { functionResponse: { id: call.id, name, response } };
        }),
      );
      contents.push({ role: "user", parts: responses });
    }
    return result();
  }

  /** Today's brief on market, business and stocks for the dashboard. Cached per user for a while to bound cost. */
  dailyBrief(user: User, refresh = false): Promise<DailyBriefDto> {
    return this.brief(user, this.dailyBriefJob(user), refresh);
  }

  /** A more detailed brief for the Market page: demand, supply, prices, and what this user could do. Cached likewise. */
  marketBrief(user: User, refresh = false): Promise<MarketBriefDto> {
    return this.brief(user, this.marketBriefJob(user), refresh);
  }

  /** A detailed brief for one Insights tab, written from that tab's MCP insights tools. Cached likewise. */
  insightsBrief(user: User, tab: InsightsBriefTab, refresh = false): Promise<InsightsBriefDto> {
    return this.brief(user, this.insightsBriefJob(user, tab), refresh);
  }

  /** A detailed brief for one Selling page, written from that page's MCP tools. Cached likewise. */
  sellingBrief(user: User, page: SellingBriefPage, refresh = false): Promise<SellingBriefDto> {
    return this.brief(user, this.sellingBriefJob(user, page), refresh);
  }

  dailyBriefJob(user: User): BriefJob<DailyBriefDto> {
    return this.job({
      kind: "daily",
      name: "today's brief",
      request: async () => {
        // Suppliers' dashboards also show their produce, so their brief covers it too.
        const supplier = user.role === "SUPPLIER";
        const [business, stocks, market, weather, floods, produce] = await Promise.all([
          this.tools.run(user, "get_business_finance"),
          this.tools.run(user, "get_stock_insights"),
          this.tools.run(user, "get_market_insights"),
          this.tools.run(user, "get_weather", { view: "mine" }),
          this.tools.run(user, "get_flood_warnings", { view: "mine" }),
          supplier ? this.tools.run(user, "list_my_produce_plans") : null,
        ]);
        const data = (o: typeof business) => (o.ok ? truncate(o.data) : { unavailable: o.error });
        return {
          contents: briefTurn(
            user,
            "Write my daily brief from this AgriSync data (JSON). Be specific: name products and give numbers " +
              "(LKR, quantities, %). If a section has no data, say so in a friendly way and suggest a next step.\n\n" +
              JSON.stringify({
                business: data(business),
                stocks: data(stocks),
                market: data(market),
                ...(produce ? { produce: data(produce) } : {}),
                weather: { atMyPlaces: data(weather), floodWarnings: data(floods) },
              }),
          ),
          config: this.briefConfig(user, "/dashboard", supplier ? SUPPLIER_BRIEF_SCHEMA : BRIEF_SCHEMA),
        };
      },
      toDto: (p) => ({
        ...stamp(),
        headline: text(p.headline),
        market: text(p.market),
        business: text(p.business),
        stocks: text(p.stocks),
        ...(user.role === "SUPPLIER" ? { produce: text(p.produce) } : {}),
        weather: text(p.weather),
      }),
    });
  }

  marketBriefJob(user: User): BriefJob<MarketBriefDto> {
    return this.job({
      kind: "market",
      name: "the market brief",
      request: async () => {
        // The same tools an AI gets over MCP, run as this user.
        const [insights, demands, offers] = await Promise.all([
          this.tools.run(user, "get_market_insights"),
          this.tools.run(user, "list_market_demands"),
          this.tools.run(user, "list_market_offers"),
        ]);
        const data = (o: typeof insights) => (o.ok ? truncate(o.data) : { unavailable: o.error });
        return {
          contents: briefTurn(
            user,
            "Write my market brief from this AgriSync market data (JSON): market-wide supply vs demand per product, " +
              "the open demand posts I can see, and the open offers for sale I can see. Be specific: name products and " +
              "give quantities with units, due dates and prices in LKR. " +
              `${MARKET_ROLE_FOCUS[user.role]} If the market is quiet, say so plainly and suggest a next step.\n\n` +
              JSON.stringify({ marketInsights: data(insights), demands: data(demands), offers: data(offers) }),
          ),
          config: this.briefConfig(user, user.role === "BUYER" ? "/dashboard/market" : "/seller/feed", MARKET_BRIEF_SCHEMA),
        };
      },
      toDto: (p) => ({
        ...stamp(),
        headline: text(p.headline),
        demand: text(p.demand),
        supply: text(p.supply),
        prices: text(p.prices),
        opportunities: list(p.opportunities),
        watch: text(p.watch),
      }),
    });
  }

  insightsBriefJob(user: User, tab: InsightsBriefTab): BriefJob<InsightsBriefDto> {
    if (tab === "produce" && user.role !== "SUPPLIER") throw new ForbiddenException("Produce insights are for suppliers only.");
    const job = this.sectionBriefJob(user, INSIGHTS_BRIEFS[tab], `insights/${tab}`);
    return { ...job, kind: `insights-${tab}`, toDto: (p) => ({ tab, ...job.toDto(p) }) };
  }

  sellingBriefJob(user: User, page: SellingBriefPage): BriefJob<SellingBriefDto> {
    if (page === "produce" && user.role !== "SUPPLIER") throw new ForbiddenException("My produce is for suppliers only.");
    const cfg = SELLING_BRIEFS[page];
    const job = this.sectionBriefJob(user, cfg, cfg.page);
    return { ...job, kind: `selling-${page}`, toDto: (p) => ({ page, ...job.toDto(p) }) };
  }

  /** A brief, from the cache or written now (`refresh`: written again, see cachedBrief). */
  brief<T>(user: User, job: BriefJob<T>, refresh = false): Promise<T> {
    return this.cachedBrief(job.kind, user, async () => this.parseBrief(job, (await this.generate(await job.request())).text ?? ""), refresh);
  }

  /**
   * A brief, streamed: `partial` events with the brief so far (missing fields are empty) while it's written, then
   * `done` with the whole brief. A cached brief, or one another request is already writing, comes as `done` only.
   * The brief is finished and cached even if the client leaves, so it isn't paid for twice.
   */
  async briefStream<T>(user: User, job: BriefJob<T>, sink: SseSink, refresh = false): Promise<void> {
    const brief = await this.cachedBrief(job.kind, user, async () => {
      let json = "";
      for await (const part of this.stream(await job.request())) {
        if (!part.text || part.thought) continue;
        json += part.text;
        const partial = parsePartialJson(json);
        if (isRecord(partial)) sink.send("partial", job.toDto(partial));
      }
      return this.parseBrief(job, json);
    }, refresh);
    sink.send("done", brief);
  }

  /**
   * One brief per kind and user per day, rebuilt after briefCacheMinutes; concurrent requests share one build.
   * `refresh` (the card's regenerate button) rebuilds it now, unless it was written in the last REFRESH_MIN_MS, so
   * repeated presses don't each cost a Gemini call.
   */
  private async cachedBrief<T>(kind: string, user: User, build: () => Promise<T>, refresh = false): Promise<T> {
    this.gemini.assertEnabled();
    // The account-wide data switches and the answer language are part of the key: changing them never serves a brief
    // built from data now off, or written in the old language.
    const key = `${kind}:${user.id}:${user.aiLanguage}:${[...user.aiDisabledSources].sort().join(",")}`;
    const day = dayKey();
    const cached = this.briefs.get(key);
    const age = cached ? Date.now() - cached.at : Infinity;
    const fresh = cached !== undefined && cached.day === day && age < this.briefTtlMs;
    if (fresh && (!refresh || age < REFRESH_MIN_MS)) return cached.data as T;
    let pending = this.briefsInFlight.get(key) as Promise<T> | undefined;
    if (!pending) {
      pending = build().finally(() => this.briefsInFlight.delete(key));
      this.briefsInFlight.set(key, pending);
    }
    const data = await pending;
    this.briefs.set(key, { kind, day, at: Date.now(), data });
    return data;
  }

  /** Checks the assistant is set up, so a brief's endpoint answers 503 before it starts. */
  private job<T>(job: BriefJob<T>): BriefJob<T> {
    this.gemini.assertEnabled();
    return job;
  }

  private parseBrief<T>(job: BriefJob<T>, json: string): T {
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {}
    if (!isRecord(parsed)) {
      this.logger.warn(`Brief (${job.kind}): Gemini didn't return valid JSON`);
      throw new BadGatewayException(`The AI assistant couldn't write ${job.name}. Try again later.`);
    }
    return job.toDto(parsed);
  }

  private briefConfig(user: User, path: string, schema: object): GenerateContentConfig {
    return {
      systemInstruction: this.systemInstruction(user, pageContext(path)),
      responseMimeType: "application/json",
      responseJsonSchema: schema,
      temperature: 0.4,
    };
  }

  /** A brief with three sections, actions and a risk, written only from the config's tools run as the user. */
  private sectionBriefJob(user: User, cfg: SectionBriefConfig, page: string): BriefJob<Omit<InsightsBriefDto, "tab">> {
    return this.job({
      kind: page,
      name: `the ${cfg.title} brief`,
      request: async () => {
        // The same tools an AI gets over MCP, run as this user.
        const outcomes = await Promise.all(cfg.tools.map((t) => this.tools.run(user, t.name, t.args)));
        const data = Object.fromEntries(cfg.tools.map((t, i) => [t.name, outcomes[i].ok ? truncate(outcomes[i].data) : { unavailable: outcomes[i].error }]));
        const schema = {
          type: "object",
          properties: {
            headline: { type: "string", description: `One short sentence: the most important thing in my ${cfg.title} right now.` },
            ...Object.fromEntries(cfg.sections.map((s) => [s.key, { type: "string", description: s.description }])),
            actions: {
              type: "array",
              items: { type: "string" },
              minItems: 2,
              maxItems: 4,
              description: "2–4 short, specific actions for this user, given their role.",
            },
            watch: { type: "string", description: "One sentence on a risk to watch." },
          },
          required: ["headline", ...cfg.sections.map((s) => s.key), "actions", "watch"],
        };
        const role = user.role as Role;
        return {
          contents: briefTurn(
            user,
            `Write my ${cfg.title} brief from this AgriSync data (JSON), keyed by the tool it came from: ${cfg.about}. ` +
              "Be specific: name products and places, and give numbers (LKR, quantities with units, %, dates). " +
              `${cfg.focus[role] ?? ""} If there's no data, or a tool says it's unavailable, say so plainly and suggest ` +
              "a next step in the portal.\n\n" +
              JSON.stringify(data),
          ),
          config: this.briefConfig(user, `/${user.role === "BUYER" ? "dashboard" : user.role.toLowerCase()}/${page}`, schema),
        };
      },
      toDto: (p) => ({
        ...stamp(),
        headline: text(p.headline),
        sections: cfg.sections.map((s) => ({ key: s.key, label: s.label, text: text(p[s.key]) })),
        actions: list(p.actions),
        watch: text(p.watch),
      }),
    });
  }

  /** Tools the user's AI may call: none for admins, who have no trading data, and none of the tabs the user turned
   * off for every AI on the MCP server page. */
  private declarations(user: User): FunctionDeclaration[] {
    if (user.role === "ADMIN") return [];
    return INSIGHTS_TOOLS.filter((t) => !isToolBlocked(user, t.name)).map((t) => {
      const parameters = toolJsonSchema(t.name);
      return { name: t.name, description: t.description, ...(parameters ? { parametersJsonSchema: parameters } : {}) };
    });
  }

  private chatInstruction(user: User, path?: string, client?: ClientType): string {
    return client === "MOBILE" ? this.systemInstruction(user, null, "mobile") : this.systemInstruction(user, pageContext(path));
  }

  private systemInstruction(user: User, page: PageContext | null, mode: "page" | "chat" | "mobile" = "page"): string {
    const where = mode === "mobile" ? "app" : "portal";
    return [
      `You are the AgriSync assistant, built into the AgriSync ${where}: a platform that connects Sri Lankan produce ` +
        `suppliers, sellers and buyers to plan supply and demand, manage stock and trade on a marketplace.`,
      `You are talking to ${user.firstName} ${user.lastName}, ${ROLE_HELP[user.role]}. Today is ${today()} (Sri Lanka time).`,
      mode === "chat"
        ? "This is the AI chat page: a long conversation the user can come back to. Answer general questions (farming, " +
          "crops, pests, soil, markets, prices, business, writing, anything else) from your own knowledge. Use the tools " +
          "for the user's own AgriSync data, and never invent their numbers. You may use fuller answers here, with " +
          "headings and lists where they help."
        : mode === "mobile"
          ? describeMobileApp(user.role)
          : describePage(page),
      user.role === "ADMIN"
        ? `You have no data tools for administrators; help with how the ${where} works.`
        : "Use the tools to read the user's own live data before answering questions about it; never invent numbers. " +
          `The tools are read-only: you can't change anything, so tell the user where in the ${where} to do it instead. ` +
          `Weather and flood tools take a view: ${VIEW_HELP}`,
      ...(accountOff(user).length
        ? [
            `The user turned off AI access to their ${accountOff(user).map((s) => s.label).join(", ")} data for every AI, in ` +
              `the MCP server settings (${mode === "mobile" ? "on the web portal: " : ""}avatar menu → MCP server). If they ask about it, say so and that only they can turn it ` +
              "back on there; don't guess their numbers.",
          ]
        : []),
      "Money is in Sri Lankan rupees (LKR); quantities are in each product's unit.",
      "Be concise and practical: short paragraphs or bullet lists, light markdown (bold, bullets) only. " +
        "If a tool says data isn't available, explain that plainly.",
      languageInstruction(user.aiLanguage),
    ].join("\n");
  }

  /** generateContent with Gemini errors turned into a 502 the portal can show. */
  private async generate(req: GenerateRequest) {
    try {
      return await this.gemini.ai.models.generateContent({ model: this.gemini.model, ...req });
    } catch (e) {
      throw this.geminiError(e);
    }
  }

  /** generateContentStream as the reply's parts, in order. Ends quietly when the request's abortSignal fires. */
  private async *stream(req: GenerateRequest, onUsage?: (usage: GenerateContentResponseUsageMetadata) => void): AsyncGenerator<Part> {
    try {
      const chunks = await this.gemini.ai.models.generateContentStream({ model: this.gemini.model, ...req });
      for await (const chunk of chunks) {
        if (chunk.usageMetadata) onUsage?.(chunk.usageMetadata);
        yield* chunk.candidates?.[0]?.content?.parts ?? [];
      }
    } catch (e) {
      if (req.config.abortSignal?.aborted) return;
      throw this.geminiError(e);
    }
  }

  private geminiError(e: unknown): HttpException {
    if (e instanceof HttpException) return e;
    this.logger.error("Gemini request failed", e instanceof Error ? e.message : String(e));
    return new BadGatewayException("The AI assistant couldn't answer right now. Try again in a moment.");
  }
}
