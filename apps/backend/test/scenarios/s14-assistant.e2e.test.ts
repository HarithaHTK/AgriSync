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
/** The streaming endpoints, beside the plain ones. */
const STREAMS: [string, string][] = [
  ["POST", "/assistant/chat/stream"],
  ["GET", "/assistant/brief/stream"],
  ["GET", "/assistant/market-brief/stream"],
  ["GET", "/assistant/insights-brief/business/stream"],
  ["GET", "/assistant/selling-brief/orders/stream"],
];

/** The events in a Server-Sent Events body, in order (keep-alive comments left out). */
function sseEvents(body: string): { event: string; data: any }[] {
  return body
    .split("\n\n")
    .map((block) => {
      const lines = block.split("\n").filter((l) => l && !l.startsWith(":"));
      const event = lines.find((l) => l.startsWith("event: "))?.slice(7);
      const data = lines.find((l) => l.startsWith("data: "))?.slice(6);
      return event && data ? { event, data: JSON.parse(data) } : null;
    })
    .filter((e) => e !== null);
}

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
      ...STREAMS,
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
      { messages: [{ role: "user", text: "hi" }], client: "PORTAL" },
    ];
    for (const body of bad) {
      for (const path of ["/assistant/chat", "/assistant/chat/stream"]) {
        const r = await seller.raw("POST", path, body);
        assert.equal(r.status, 400, `${path} ${JSON.stringify(body).slice(0, 80)}`);
      }
    }
  });

  it("S14.3 admins can't get a trading brief", async () => {
    const admin = new Session(process.env.ADMIN_EMAIL ?? "admin@agrisync.com");
    await admin.call("POST", "/auth/login", { email: admin.email, password: process.env.ADMIN_PASSWORD ?? "Password@123" });
    assert.equal((await admin.get<{ briefs: boolean }>("/assistant/status")).briefs, false);
    assert.equal((await admin.raw("GET", "/assistant/brief")).status, 403);
    assert.equal((await admin.raw("GET", "/assistant/market-brief")).status, 403);
    assert.equal((await admin.raw("GET", "/assistant/insights-brief/stocks")).status, 403);
    assert.equal((await admin.raw("GET", "/assistant/selling-brief/orders")).status, 403);
    for (const [method, path] of STREAMS.filter(([m]) => m === "GET")) assert.equal((await admin.raw(method, path)).status, 403, path);
  });

  it("S14.8 rejects an unknown Selling page, and My produce for anyone but a supplier", async () => {
    const seller = await as("seller", 1);
    assert.equal((await seller.raw("GET", "/assistant/selling-brief/business")).status, 400);
    assert.equal((await seller.raw("GET", "/assistant/selling-brief/produce")).status, 403);
    assert.equal((await seller.raw("GET", "/assistant/selling-brief/business/stream")).status, 400);
    assert.equal((await seller.raw("GET", "/assistant/selling-brief/produce/stream")).status, 403);
    const buyer = await as("buyer", 1);
    assert.equal((await buyer.raw("GET", "/assistant/selling-brief/produce")).status, 403);
  });

  it("S14.7 rejects an unknown Insights tab, and Produce insights for anyone but a supplier", async () => {
    const seller = await as("seller", 1);
    const buyer = await as("buyer", 1);
    for (const s of [seller, buyer]) {
      assert.equal((await s.raw("GET", "/assistant/insights-brief/produce")).status, 403);
      assert.equal((await s.raw("GET", "/assistant/insights-brief/produce/stream")).status, 403);
    }
    assert.equal((await seller.raw("GET", "/assistant/insights-brief/orders")).status, 400);
    assert.equal((await seller.raw("GET", "/assistant/insights-brief/orders/stream")).status, 400);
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
      for (const [method, path] of STREAMS) {
        const body = method === "POST" ? { messages: [{ role: "user", text: "hi" }] } : undefined;
        assert.equal((await seller.raw(method, path, body)).status, 503, path);
      }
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
    for (const key of ["date", "generatedAt", "headline", "market", "business", "stocks", "weather"]) assert.ok(brief[key], key);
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

  it("S14.9 streams a chat reply and a brief (when the assistant is on)", async (t) => {
    const seller = await as("seller", 1);
    if (!(await status(seller))) {
      t.diagnostic("Gemini isn't configured on the backend: the off state is checked in S14.4.");
      return;
    }

    const chat = await seller.raw<string>("POST", "/assistant/chat/stream", {
      path: "/seller/insights/market",
      messages: [{ role: "user", text: "Using my market insights, which products are short right now?" }],
    });
    assert.equal(chat.status, 200);
    const events = sseEvents(chat.body);
    const done = events.at(-1);
    assert.equal(done?.event, "done", JSON.stringify(events.at(-1)));
    const deltas = events.filter((e) => e.event === "delta").map((e) => e.data.text).join("");
    assert.ok(deltas.length > 0);
    assert.equal(done.data.reply, deltas.trim());
    assert.ok(done.data.toolsUsed.includes("get_market_insights"), `tools used: ${done.data.toolsUsed.join(", ")}`);
    assert.ok(events.some((e) => e.event === "tool" && e.data.name === "get_market_insights"));

    // Partials while it's written (none if S14.4 already cached it), then done; the stream and the plain endpoint share the cache.
    const brief = await seller.raw<string>("GET", "/assistant/insights-brief/weather/stream");
    assert.equal(brief.status, 200);
    const briefEvents = sseEvents(brief.body);
    const last = briefEvents.at(-1);
    assert.equal(last?.event, "done");
    assert.equal(last.data.tab, "weather");
    assert.equal(last.data.sections.length, 3);
    for (const e of briefEvents.slice(0, -1)) assert.equal(e.event, "partial");
    assert.equal((await seller.get<Record<string, string>>("/assistant/insights-brief/weather")).generatedAt, last.data.generatedAt);
  });

  it("S14.10 writes a brief again on request, but not twice within 30 seconds", async (t) => {
    const seller = await as("seller", 1);
    for (const path of ["/assistant/brief?refresh=nope", "/assistant/market-brief/stream?refresh=yes", "/assistant/insights-brief/stocks?refresh=2"]) {
      assert.equal((await seller.raw("GET", path)).status, 400, path);
    }
    if (!(await status(seller))) {
      assert.equal((await seller.raw("GET", "/assistant/brief?refresh=true")).status, 503);
      t.diagnostic("Gemini isn't configured on the backend: checked validation only.");
      return;
    }
    // Written in S14.4, minutes ago: refresh writes a new one.
    const before = await seller.get<Record<string, string>>("/assistant/brief");
    const fresh = await seller.get<Record<string, string>>("/assistant/brief?refresh=true");
    assert.ok(fresh.headline);
    if (Date.now() - Date.parse(before.generatedAt) > 30_000) assert.ok(fresh.generatedAt > before.generatedAt, "refresh didn't write a new brief");
    // Pressed again right away: the brief just written comes back (no second Gemini call), and the cache has it.
    assert.equal((await seller.get<Record<string, string>>("/assistant/brief?refresh=1")).generatedAt, fresh.generatedAt);
    assert.equal((await seller.get<Record<string, string>>("/assistant/brief")).generatedAt, fresh.generatedAt);
  });
});
