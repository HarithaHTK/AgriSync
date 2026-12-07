/**
 * S17 – Account-wide AI data access (MCP server page): a data tab the user turns off there can't be read by any AI:
 * tools connected over MCP, the assistant, AI chat or briefs, whatever a chat's own settings say.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BASE, Session } from "../support/api.ts";

const PW = "AiAccess@12345";
const MARKET_TOOLS = ["get_market_insights", "list_market_demands", "list_market_offers"];

async function register(prefix: string, accountType: "BUYER" | "SELLER" | "SUPPLIER"): Promise<Session> {
  const email = `${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}@test.com`;
  const s = new Session(email);
  await s.post("/auth/register", { firstName: "Ai", lastName: prefix, email, password: PW, confirmPassword: PW, accountType });
  return s;
}

let rpcId = 0;
async function mcp(token: string, method: string, params: Record<string, unknown> = {}) {
  const res = await fetch(`${BASE}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${token}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params }),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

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

describe("S17 AI data access", () => {
  it("S17.1 needs a trading user, and validates the tabs", async () => {
    assert.equal((await fetch(`${BASE}/mcp/data-access`)).status, 401);
    const admin = new Session(process.env.ADMIN_EMAIL ?? "admin@agrisync.com");
    await admin.call("POST", "/auth/login", { email: admin.email, password: process.env.ADMIN_PASSWORD ?? "Password@123" });
    assert.equal((await admin.raw("GET", "/mcp/data-access")).status, 403);
    assert.equal((await admin.raw("PUT", "/mcp/data-access", { disabledSources: [] })).status, 403);

    const seller = await register("aia1", "SELLER");
    for (const body of [{}, { disabledSources: ["nope"] }, { disabledSources: "market" }, { disabledSources: ["market"], extra: 1 }]) {
      assert.equal((await seller.raw("PUT", "/mcp/data-access", body)).status, 400, JSON.stringify(body));
    }
  });

  it("S17.2 everything is on until the user turns a tab off, by role", async () => {
    const seller = await register("aia2", "SELLER");
    const access = await seller.get("/mcp/data-access");
    assert.ok(access.sources.every((s: any) => s.enabled));
    assert.ok(!access.sources.some((s: any) => s.key === "produce"));
    const supplier = await register("aia2s", "SUPPLIER");
    assert.ok((await supplier.get("/mcp/data-access")).sources.some((s: any) => s.key === "produce"));

    const off = await seller.call("PUT", "/mcp/data-access", { disabledSources: ["market", "market", "weather"] });
    assert.deepEqual(off.sources.filter((s: any) => !s.enabled).map((s: any) => s.key), ["market", "weather"]);
    assert.deepEqual((await seller.get("/mcp/data-access")).sources.filter((s: any) => !s.enabled).map((s: any) => s.key), ["market", "weather"]);
    const on = await seller.call("PUT", "/mcp/data-access", { disabledSources: [] });
    assert.ok(on.sources.every((s: any) => s.enabled));
  });

  it("S17.3 connected AI tools can't list or call a tab that's off", async () => {
    const seller = await register("aia3", "SELLER");
    const { token } = await seller.post("/mcp/tokens", { name: "test", expiresInDays: 30 });
    const names = async () => ((await mcp(token, "tools/list")).body.result.tools as { name: string }[]).map((t) => t.name);
    assert.ok((await names()).includes("get_market_insights"));

    await seller.call("PUT", "/mcp/data-access", { disabledSources: ["market"] });
    const listed = await names();
    for (const t of MARKET_TOOLS) assert.ok(!listed.includes(t), `${t} still listed`);
    assert.ok(listed.includes("get_business_finance"));
    const call = await mcp(token, "tools/call", { name: "get_market_insights", arguments: {} });
    assert.ok(call.body.error || call.body.result?.isError, JSON.stringify(call.body));

    await seller.call("PUT", "/mcp/data-access", { disabledSources: [] });
    assert.ok((await names()).includes("get_market_insights"));
  });

  it("S17.4 overrides a chat that allows the tab", async (t) => {
    const seller = await register("aia4", "SELLER");
    await seller.call("PUT", "/mcp/data-access", { disabledSources: ["market"] });
    const list = await seller.get("/assistant/chats");
    assert.equal(list.dataSources.find((d: any) => d.key === "market").blocked, true);
    assert.equal(list.dataSources.find((d: any) => d.key === "business").blocked, false);

    if (!(await seller.get<{ enabled: boolean }>("/assistant/status")).enabled) {
      t.diagnostic("Gemini isn't configured on the backend: skipped the live turn.");
      return;
    }
    // The chat allows every tab; the account-wide switch still wins.
    const chat = await seller.post("/assistant/chats", { disabledSources: [] });
    const res = await seller.raw<string>("POST", `/assistant/chats/${chat.id}/messages/stream`, { text: "Using my market data, which products are short in the market right now?" });
    assert.equal(res.status, 200);
    const done = sseEvents(res.body).at(-1);
    assert.equal(done?.event, "done");
    for (const tool of MARKET_TOOLS) assert.ok(!done.data.toolsUsed.includes(tool), `read ${tool} while it's off for every AI`);
  });
});
