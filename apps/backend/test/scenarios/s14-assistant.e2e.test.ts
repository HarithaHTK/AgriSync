/**
 * S14 – AI assistant (Gemini): signed-in users get a page-aware chat, a sign-in greeting, a daily brief on the
 * dashboard, a market brief on the Market page, and a brief on each Insights tab and each Selling page. Without Gemini configured the assistant reports itself off and its
 * AI endpoints answer 503; with it configured (GOOGLE_GENAI_USE_VERTEXAI or GEMINI_API_KEY on the backend) the live
 * calls are checked too.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { as, BASE, Session } from "../support/api.ts";

const TABS = ["business", "stocks", "market", "weather"];
/** Selling pages a seller has a brief on ("produce" is for suppliers only). */
const SELLING = ["stocks", "orders", "requests"];
const status = async (s: Session) => (await s.get<{ enabled: boolean }>("/assistant/status")).enabled;

describe("S14 AI assistant", () => {
  it("S14.1 requires a signed-in user", async () => {
    for (const [method, path] of [
      ["GET", "/assistant/status"],
      ["POST", "/assistant/greeting"],
      ["POST", "/assistant/chat"],
      ["GET", "/assistant/brief"],
      ["GET", "/assistant/market-brief"],
      ["GET", "/assistant/insights-brief/business"],
      ["GET", "/assistant/selling-brief/orders"],
    ]) {
      const res = await fetch(`${BASE}${path}`, { method, headers: { "content-type": "application/json" }, body: method === "POST" ? "{}" : undefined });
      assert.equal(res.status, 401, `${method} ${path}`);
    }
  });

  it("S14.2 validates chat input", async () => {
    const seller = await as("seller", 1);
    const bad = [
      {},
      { messages: [] },
      { messages: [{ role: "system", text: "hi" }] },
      { messages: [{ role: "user", text: "" }] },
      { messages: [{ role: "user", text: "x".repeat(4001) }] },
      { messages: Array.from({ length: 31 }, () => ({ role: "user", text: "hi" })) },
      { messages: [{ role: "user", text: "hi" }], path: "https://evil.example/" },
      { messages: [{ role: "user", text: "hi" }], extra: true },
    ];
    for (const body of bad) {
      const r = await seller.raw("POST", "/assistant/chat", body);
      assert.equal(r.status, 400, JSON.stringify(body).slice(0, 80));
    }
  });

  it("S14.3 admins can't get a trading brief", async () => {
    const admin = new Session(process.env.ADMIN_EMAIL ?? "admin@agrisync.com");
    await admin.call("POST", "/auth/login", { email: admin.email, password: process.env.ADMIN_PASSWORD ?? "Password@123" });
    assert.equal((await admin.raw("GET", "/assistant/brief")).status, 403);
    assert.equal((await admin.raw("GET", "/assistant/market-brief")).status, 403);
    assert.equal((await admin.raw("GET", "/assistant/insights-brief/stocks")).status, 403);
    assert.equal((await admin.raw("GET", "/assistant/selling-brief/orders")).status, 403);
  });

  it("S14.8 rejects an unknown Selling page, and My produce for anyone but a supplier", async () => {
    const seller = await as("seller", 1);
    assert.equal((await seller.raw("GET", "/assistant/selling-brief/business")).status, 400);
    assert.equal((await seller.raw("GET", "/assistant/selling-brief/produce")).status, 403);
    const buyer = await as("buyer", 1);
    assert.equal((await buyer.raw("GET", "/assistant/selling-brief/produce")).status, 403);
  });

  it("S14.7 rejects an unknown Insights tab", async () => {
    const seller = await as("seller", 1);
    assert.equal((await seller.raw("GET", "/assistant/insights-brief/orders")).status, 400);
  });

  it("S14.4 greets, chats about the open page and briefs the dashboard (or says it's off)", async (t) => {
    const seller = await as("seller", 1);
    if (!(await status(seller))) {
      assert.equal((await seller.raw("POST", "/assistant/greeting", { path: "/seller" })).status, 503);
      assert.equal((await seller.raw("POST", "/assistant/chat", { messages: [{ role: "user", text: "hi" }] })).status, 503);
      assert.equal((await seller.raw("GET", "/assistant/brief")).status, 503);
      assert.equal((await seller.raw("GET", "/assistant/market-brief")).status, 503);
      for (const tab of TABS) assert.equal((await seller.raw("GET", `/assistant/insights-brief/${tab}`)).status, 503, tab);
      for (const page of SELLING) assert.equal((await seller.raw("GET", `/assistant/selling-brief/${page}`)).status, 503, page);
      t.diagnostic("Gemini isn't configured on the backend: checked the off state only.");
      return;
    }

    const { greeting } = await seller.post<{ greeting: string }>("/assistant/greeting", { path: "/seller" });
    assert.ok(greeting.length > 0);

    const chat = await seller.post<{ reply: string; toolsUsed: string[] }>("/assistant/chat", {
      path: "/seller/insights/market",
      messages: [{ role: "user", text: "Using my market insights, which products are short right now?" }],
    });
    assert.ok(chat.reply.length > 0);
    assert.ok(chat.toolsUsed.includes("get_market_insights"), `tools used: ${chat.toolsUsed.join(", ")}`);

    const brief = await seller.get<Record<string, string>>("/assistant/brief");
    for (const key of ["date", "generatedAt", "headline", "market", "business", "stocks"]) assert.ok(brief[key], key);
    // Cached: the second call returns the same brief.
    assert.equal((await seller.get<Record<string, string>>("/assistant/brief")).generatedAt, brief.generatedAt);

    const market = await seller.get<Record<string, any>>("/assistant/market-brief");
    for (const key of ["headline", "demand", "supply", "prices", "watch"]) assert.equal(typeof market[key], "string", key);
    assert.ok(Array.isArray(market.opportunities) && market.opportunities.length <= 4);
    assert.equal((await seller.get<Record<string, string>>("/assistant/market-brief")).generatedAt, market.generatedAt);

    for (const tab of TABS) {
      const ib = await seller.get<Record<string, any>>(`/assistant/insights-brief/${tab}`);
      assert.equal(ib.tab, tab);
      for (const key of ["date", "generatedAt", "headline", "watch"]) assert.equal(typeof ib[key], "string", `${tab}.${key}`);
      assert.equal(ib.sections.length, 3, tab);
      for (const s of ib.sections) for (const key of ["key", "label", "text"]) assert.equal(typeof s[key], "string", `${tab}.sections.${key}`);
      assert.ok(Array.isArray(ib.actions) && ib.actions.length <= 4, tab);
      assert.equal((await seller.get<Record<string, string>>(`/assistant/insights-brief/${tab}`)).generatedAt, ib.generatedAt, tab);
    }

    for (const page of SELLING) {
      const sb = await seller.get<Record<string, any>>(`/assistant/selling-brief/${page}`);
      assert.equal(sb.page, page);
      for (const key of ["date", "generatedAt", "headline", "watch"]) assert.equal(typeof sb[key], "string", `${page}.${key}`);
      assert.equal(sb.sections.length, 3, page);
      assert.ok(Array.isArray(sb.actions) && sb.actions.length <= 4, page);
      assert.equal((await seller.get<Record<string, string>>(`/assistant/selling-brief/${page}`)).generatedAt, sb.generatedAt, page);
    }
  });
});
