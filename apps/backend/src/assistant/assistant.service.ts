import { BadGatewayException, HttpException, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { FunctionCallingConfigMode, type Content, type FunctionDeclaration, type GenerateContentConfig, type Part } from "@google/genai";
import type { AppConfig } from "../config/configuration.js";
import type { User } from "../generated/prisma/client.js";
import { INSIGHTS_TOOLS, toolJsonSchema, VIEW_HELP } from "../insights-tools/insights-tools.js";
import { InsightsToolsService } from "../insights-tools/insights-tools.service.js";
import type { AssistantMessageDto, DailyBriefDto, MarketBriefDto } from "./dto/assistant.dto.js";
import { GeminiService } from "./gemini.service.js";
import { pageContext, type PageContext } from "./page-context.js";

/** Most function-calling rounds per chat turn before the assistant has to answer with what it has. */
const MAX_TOOL_ROUNDS = 5;
/** Tool results larger than this are cut before going to the model, to bound cost. */
const MAX_TOOL_CHARS = 60_000;
const TIME_ZONE = "Asia/Colombo";

const ROLE_HELP: Record<User["role"], string> = {
  BUYER: "a buyer (a business that buys produce, keeps stock and can sell it on)",
  SELLER: "a seller (a trader who buys and sells produce)",
  SUPPLIER: "a supplier (a producer or grower who supplies produce)",
  ADMIN: "an administrator of AgriSync (manages users and system health; has no trading data)",
};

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
  },
  required: ["headline", "market", "business", "stocks"],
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

type Brief = { kind: string; day: string; at: number; data: unknown };

/**
 * The in-portal AI assistant on Gemini: page-aware chat with the read-only insights tools, a sign-in greeting, and the
 * dashboard's daily brief. Tools run as the signed-in user through InsightsToolsService, exactly like the MCP server.
 */
@Injectable()
export class AssistantService {
  private readonly logger = new Logger(AssistantService.name);
  /** Briefs per kind ("daily", "market") and user, reused for a while to bound cost. */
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

  /** One chat turn: the conversation so far (ending with the user's message) → the assistant's reply. */
  async chat(user: User, messages: AssistantMessageDto[], path?: string): Promise<{ reply: string; toolsUsed: string[] }> {
    const page = pageContext(path);
    const declarations = this.declarations(user);
    const config: GenerateContentConfig = {
      systemInstruction: this.systemInstruction(user, page),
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
        return { reply: reply || "Sorry, I couldn't come up with an answer to that. Could you rephrase it?", toolsUsed: [...toolsUsed] };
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

  /** Today's brief on market, business and stocks for the dashboard. Cached per user for a while to bound cost. */
  dailyBrief(user: User): Promise<DailyBriefDto> {
    return this.cachedBrief("daily", user, () => this.buildBrief(user));
  }

  /** A more detailed brief for the Market page: demand, supply, prices, and what this user could do. Cached likewise. */
  marketBrief(user: User): Promise<MarketBriefDto> {
    return this.cachedBrief("market", user, () => this.buildMarketBrief(user));
  }

  /** One brief per kind and user per day, rebuilt after briefCacheMinutes; concurrent requests share one build. */
  private async cachedBrief<T>(kind: string, user: User, build: () => Promise<T>): Promise<T> {
    this.gemini.assertEnabled();
    const key = `${kind}:${user.id}`;
    const day = dayKey();
    const cached = this.briefs.get(key);
    if (cached && cached.day === day && Date.now() - cached.at < this.briefTtlMs) return cached.data as T;
    let pending = this.briefsInFlight.get(key) as Promise<T> | undefined;
    if (!pending) {
      pending = build().finally(() => this.briefsInFlight.delete(key));
      this.briefsInFlight.set(key, pending);
    }
    const data = await pending;
    this.briefs.set(key, { kind, day, at: Date.now(), data });
    return data;
  }

  private async buildMarketBrief(user: User): Promise<MarketBriefDto> {
    // The same tools an AI gets over MCP, run as this user.
    const [insights, demands, offers] = await Promise.all([
      this.tools.run(user, "get_market_insights"),
      this.tools.run(user, "list_market_demands"),
      this.tools.run(user, "list_market_offers"),
    ]);
    const data = (o: typeof insights) => (o.ok ? truncate(o.data) : { unavailable: o.error });
    const res = await this.generate({
      contents: [
        {
          role: "user",
          parts: [
            {
              text:
                "Write my market brief from this AgriSync market data (JSON): market-wide supply vs demand per product, " +
                "the open demand posts I can see, and the open offers for sale I can see. Be specific: name products and " +
                "give quantities with units, due dates and prices in LKR. " +
                `${MARKET_ROLE_FOCUS[user.role]} If the market is quiet, say so plainly and suggest a next step.\n\n` +
                JSON.stringify({ marketInsights: data(insights), demands: data(demands), offers: data(offers) }),
            },
          ],
        },
      ],
      config: {
        systemInstruction: this.systemInstruction(user, pageContext(user.role === "BUYER" ? "/dashboard/market" : "/seller/feed")),
        responseMimeType: "application/json",
        responseJsonSchema: MARKET_BRIEF_SCHEMA,
        temperature: 0.4,
      },
    });
    let parsed: Partial<Record<keyof MarketBriefDto, unknown>>;
    try {
      parsed = JSON.parse(res.text ?? "");
    } catch {
      this.logger.warn("Market brief: Gemini didn't return valid JSON");
      throw new BadGatewayException("The AI assistant couldn't write the market brief. Try again later.");
    }
    const text = (v: unknown) => (typeof v === "string" ? v : "");
    return {
      date: today(),
      generatedAt: new Date().toISOString(),
      headline: text(parsed.headline),
      demand: text(parsed.demand),
      supply: text(parsed.supply),
      prices: text(parsed.prices),
      opportunities: Array.isArray(parsed.opportunities) ? parsed.opportunities.filter((o) => typeof o === "string").slice(0, 4) : [],
      watch: text(parsed.watch),
    };
  }

  private async buildBrief(user: User): Promise<DailyBriefDto> {
    const [business, stocks, market] = await Promise.all([
      this.tools.run(user, "get_business_finance"),
      this.tools.run(user, "get_stock_insights"),
      this.tools.run(user, "get_market_insights"),
    ]);
    const data = (o: typeof business) => (o.ok ? truncate(o.data) : { unavailable: o.error });
    const res = await this.generate({
      contents: [
        {
          role: "user",
          parts: [
            {
              text:
                "Write my daily brief from this AgriSync data (JSON). Be specific: name products and give numbers " +
                "(LKR, quantities, %). If a section has no data, say so in a friendly way and suggest a next step.\n\n" +
                JSON.stringify({ business: data(business), stocks: data(stocks), market: data(market) }),
            },
          ],
        },
      ],
      config: {
        systemInstruction: this.systemInstruction(user, pageContext("/dashboard")),
        responseMimeType: "application/json",
        responseJsonSchema: BRIEF_SCHEMA,
        temperature: 0.4,
      },
    });
    try {
      const parsed = JSON.parse(res.text ?? "") as Omit<DailyBriefDto, "date" | "generatedAt">;
      return {
        date: today(),
        generatedAt: new Date().toISOString(),
        headline: String(parsed.headline ?? ""),
        market: String(parsed.market ?? ""),
        business: String(parsed.business ?? ""),
        stocks: String(parsed.stocks ?? ""),
      };
    } catch {
      this.logger.warn("Daily brief: Gemini didn't return valid JSON");
      throw new BadGatewayException("The AI assistant couldn't write today's brief. Try again later.");
    }
  }

  /** Tools the user's AI may call: none for admins, who have no trading data. */
  private declarations(user: User): FunctionDeclaration[] {
    if (user.role === "ADMIN") return [];
    return INSIGHTS_TOOLS.map((t) => {
      const parameters = toolJsonSchema(t.name);
      return { name: t.name, description: t.description, ...(parameters ? { parametersJsonSchema: parameters } : {}) };
    });
  }

  private systemInstruction(user: User, page: PageContext | null): string {
    return [
      `You are the AgriSync assistant, built into the AgriSync portal: a platform that connects Sri Lankan produce ` +
        `suppliers, sellers and buyers to plan supply and demand, manage stock and trade on a marketplace.`,
      `You are talking to ${user.firstName} ${user.lastName}, ${ROLE_HELP[user.role]}. Today is ${today()} (Sri Lanka time).`,
      describePage(page),
      user.role === "ADMIN"
        ? "You have no data tools for administrators; help with how the portal works."
        : "Use the tools to read the user's own live data before answering questions about it; never invent numbers. " +
          "The tools are read-only: you can't change anything, so tell the user where in the portal to do it instead. " +
          `Weather and flood tools take a view: ${VIEW_HELP}`,
      "Money is in Sri Lankan rupees (LKR); quantities are in each product's unit.",
      "Be concise and practical: short paragraphs or bullet lists, light markdown (bold, bullets) only. " +
        "If a tool says data isn't available, explain that plainly.",
    ].join("\n");
  }

  /** generateContent with Gemini errors turned into a 502 the portal can show. */
  private async generate(req: { contents: Content[]; config: GenerateContentConfig }) {
    try {
      return await this.gemini.ai.models.generateContent({ model: this.gemini.model, ...req });
    } catch (e) {
      if (e instanceof HttpException) throw e;
      this.logger.error("Gemini request failed", e instanceof Error ? e.message : String(e));
      throw new BadGatewayException("The AI assistant couldn't answer right now. Try again in a moment.");
    }
  }
}
