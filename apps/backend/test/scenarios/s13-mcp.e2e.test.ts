/**
 * S13 – MCP server: a user connects their own AI tool with a personal token or OAuth 2.1, and it can read only that
 * user's insights. Uses freshly registered accounts so demo users are never modified.
 */
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { describe, it } from "node:test";
import { BASE, Session } from "../support/api.ts";

const PW = "McpServer@12345";
const ORIGIN = BASE.replace(/\/api$/, "");
const REDIRECT = "http://127.0.0.1:8976/callback";

async function register(prefix: string, accountType: "BUYER" | "SELLER" | "SUPPLIER"): Promise<Session> {
  const email = `${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}@test.com`;
  const s = new Session(email);
  await s.post("/auth/register", { firstName: "Mcp", lastName: prefix, email, password: PW, confirmPassword: PW, accountType });
  return s;
}

let rpcId = 0;
/** One MCP JSON-RPC call to /api/mcp with a Bearer token. */
async function mcp(token: string | null, method: string, params: Record<string, unknown> = {}) {
  const res = await fetch(`${BASE}/mcp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params }),
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
}

const initialize = (token: string) =>
  mcp(token, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "s13", version: "1" } });

/** Calls a tool and returns its parsed JSON result. */
async function callTool(token: string, name: string, args: Record<string, unknown> = {}) {
  const r = await mcp(token, "tools/call", { name, arguments: args });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.result as { isError?: boolean; content: { type: string; text: string }[] };
}

async function form(path: string, fields: Record<string, string>) {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields).toString(),
  });
  return { status: res.status, headers: res.headers, body: await res.json().catch(() => null) };
}

describe("S13 MCP server", () => {
  it("S13.1 a personal token reads the user's own insights until it is revoked", async () => {
    const seller = await register("mcp1", "SELLER");

    const info = await seller.get("/mcp/info");
    assert.match(info.url, /\/api\/mcp$/);
    assert.deepEqual(
      info.tools.map((t: { name: string }) => t.name).sort(),
      [
        "get_business_finance",
        "get_flood_warnings",
        "get_market_insights",
        "get_stock_insights",
        "get_weather",
        "list_market_demands",
        "list_market_offers",
        "list_my_offers",
        "list_my_orders",
        "list_my_produce_plans",
        "list_my_requests",
        "list_stock_lots",
      ],
    );

    const created = await seller.post("/mcp/tokens", { name: "Claude Code", expiresInDays: 30 });
    assert.match(created.token, /^agsk_/);
    assert.ok(created.token.startsWith(created.prefix));
    const listed = await seller.get("/mcp/tokens");
    assert.equal(listed.tokens.length, 1);
    assert.ok(!("token" in listed.tokens[0]), "the secret is never listed");

    const init = await initialize(created.token);
    assert.equal(init.status, 200);
    assert.equal(init.body.result.serverInfo.name, "agrisync");

    const tools = await mcp(created.token, "tools/list");
    assert.equal(tools.body.result.tools.length, 12);
    for (const t of tools.body.result.tools) assert.equal(t.annotations.readOnlyHint, true, `${t.name} is read-only`);

    const market = await callTool(created.token, "get_market_insights");
    assert.ok(!market.isError);
    assert.ok("totals" in JSON.parse(market.content[0].text));

    const stocks = await callTool(created.token, "get_stock_insights");
    assert.deepEqual(JSON.parse(stocks.content[0].text), { products: [] });

    const finance = JSON.parse((await callTool(created.token, "get_business_finance")).content[0].text);
    assert.ok("totals" in finance.finance);
    assert.deepEqual(finance.orders, []);

    // Market listings match what the seller sees on the Market page, compacted (no ids or history).
    const offers = JSON.parse((await callTool(created.token, "list_market_offers")).content[0].text);
    const openOffers = (await seller.get("/offers?status=OPEN")).filter((o: any) => !o.expired && o.available > 0);
    assert.equal(offers.total, openOffers.length);
    assert.equal(offers.shown, Math.min(openOffers.length, 50));
    for (const o of offers.offers) {
      assert.ok(!("id" in o) && !("requests" in o), "offers are compacted");
      assert.ok(typeof o.unitPriceLkr === "number");
    }
    const demands = JSON.parse((await callTool(created.token, "list_market_demands", { limit: 5 })).content[0].text);
    const openPosts = (await seller.get("/feed?status=OPEN")).filter((p: any) => p.remaining > 0);
    assert.equal(demands.total, openPosts.length);
    assert.ok(demands.demands.length <= 5);
    for (const d of demands.demands) assert.ok(!("events" in d) && !("id" in d), "demands are compacted");
    const bad = await callTool(created.token, "list_market_offers", { availability: "yesterday" });
    assert.equal(bad.isError, true);

    // Selling tools: a new seller has no orders, offers or requests yet; produce plans are for suppliers only.
    const orders = JSON.parse((await callTool(created.token, "list_my_orders")).content[0].text);
    assert.equal(orders.total, (await seller.get("/orders")).length);
    assert.deepEqual(orders.totals.byStatus, {});
    const myOffers = JSON.parse((await callTool(created.token, "list_my_offers")).content[0].text);
    assert.equal(myOffers.total, (await seller.get("/offers/mine")).length);
    const requests = JSON.parse((await callTool(created.token, "list_my_requests", { side: "selling" })).content[0].text);
    assert.equal(requests.total, (await seller.get("/supply-requests/mine")).length);
    assert.equal(requests.totals.needYourReply, 0);
    const plans = await callTool(created.token, "list_my_produce_plans");
    assert.equal(plans.isError, true);
    assert.match(plans.content[0].text, /suppliers/);
    assert.equal((await callTool(created.token, "list_my_requests", { place: "nowhere" })).isError, true);

    // No saved locations yet: weather for "mine" is empty (or a tool error if Google isn't configured), never a crash.
    const weather = await callTool(created.token, "get_weather", { view: "mine" });
    assert.equal(weather.content[0].type, "text");

    await seller.del(`/mcp/tokens/${created.id}`);
    const after = await mcp(created.token, "tools/list");
    assert.equal(after.status, 401);
    assert.match(after.headers.get("www-authenticate") ?? "", /invalid_token.*resource_metadata=/);
  });

  it("S13.2 requests without a token point the AI tool at OAuth discovery", async () => {
    const r = await mcp(null, "tools/list");
    assert.equal(r.status, 401);
    const header = r.headers.get("www-authenticate") ?? "";
    const metadataUrl = /resource_metadata="([^"]+)"/.exec(header)?.[1];
    assert.ok(metadataUrl, header);

    const prm = await (await fetch(`${ORIGIN}/.well-known/oauth-protected-resource/api/mcp`)).json();
    assert.match(prm.resource, /\/api\/mcp$/);
    const as = await (await fetch(`${ORIGIN}/.well-known/oauth-authorization-server`)).json();
    assert.deepEqual(as.code_challenge_methods_supported, ["S256"]);
    assert.equal(as.issuer, prm.authorization_servers[0]);
  });

  it("S13.3 OAuth: register, allow, exchange with PKCE, call tools, rotate refresh tokens, detect reuse", async () => {
    const buyer = await register("mcp3", "BUYER");
    const prm = await (await fetch(`${ORIGIN}/.well-known/oauth-protected-resource`)).json();

    const reg = await fetch(`${BASE}/oauth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ client_name: "S13 tool", redirect_uris: [REDIRECT] }),
    });
    assert.equal(reg.status, 201);
    const client = await reg.json();
    assert.equal(client.token_endpoint_auth_method, "none");

    const verifier = randomBytes(32).toString("base64url");
    const params = {
      client_id: client.client_id,
      redirect_uri: REDIRECT,
      response_type: "code",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
      state: "xyz",
      scope: "insights:read",
      resource: prm.resource,
    };

    const authorize = await fetch(`${BASE}/oauth/authorize?${new URLSearchParams(params)}`, { redirect: "manual" });
    assert.equal(authorize.status, 302);
    const consentUrl = new URL(authorize.headers.get("location")!);
    assert.equal(consentUrl.pathname, "/oauth/consent");
    assert.equal(consentUrl.searchParams.get("client_id"), client.client_id);

    const details = await buyer.get(`/oauth/authorize/consent?${new URLSearchParams(params)}`);
    assert.equal(details.clientName, "S13 tool");
    assert.equal(details.redirectHost, "127.0.0.1:8976");

    // Denying sends the tool an access_denied error.
    const denied = new URL((await buyer.post("/oauth/authorize/decision", { ...params, approve: false })).redirectTo);
    assert.equal(denied.searchParams.get("error"), "access_denied");
    assert.equal(denied.searchParams.get("state"), "xyz");

    const allowed = new URL((await buyer.post("/oauth/authorize/decision", { ...params, approve: true })).redirectTo);
    const code = allowed.searchParams.get("code")!;
    assert.match(code, /^agsc_/);
    assert.equal(allowed.searchParams.get("state"), "xyz");

    const tokenFields = { grant_type: "authorization_code", code, client_id: client.client_id, redirect_uri: REDIRECT, resource: prm.resource };
    const wrongVerifier = await form("/oauth/token", { ...tokenFields, code_verifier: randomBytes(32).toString("base64url") });
    assert.equal(wrongVerifier.status, 400);
    assert.equal(wrongVerifier.body.error, "invalid_grant");

    const issued = await form("/oauth/token", { ...tokenFields, code_verifier: verifier });
    assert.equal(issued.status, 200, JSON.stringify(issued.body));
    assert.equal(issued.headers.get("cache-control"), "no-store");
    assert.equal(issued.body.token_type, "Bearer");
    assert.match(issued.body.access_token, /^agso_/);

    // The code works once.
    const again = await form("/oauth/token", { ...tokenFields, code_verifier: verifier });
    assert.equal(again.body.error, "invalid_grant");

    const access = await buyer.get("/mcp/tokens");
    assert.equal(access.connections.length, 0, "reusing the code revoked the grant it issued");

    // Start over now that the code reuse ended the first grant.
    const allowed2 = new URL((await buyer.post("/oauth/authorize/decision", { ...params, approve: true })).redirectTo);
    const issued2 = await form("/oauth/token", { ...tokenFields, code: allowed2.searchParams.get("code")!, code_verifier: verifier });
    assert.equal(issued2.status, 200);

    const finance = JSON.parse((await callTool(issued2.body.access_token, "get_business_finance")).content[0].text);
    assert.ok("totals" in finance.finance);
    assert.ok(!("orders" in finance), "buyers' Business tab has no orders");

    const conn = await buyer.get("/mcp/tokens");
    assert.equal(conn.connections.length, 1);
    assert.equal(conn.connections[0].name, "S13 tool");

    const refreshed = await form("/oauth/token", {
      grant_type: "refresh_token",
      refresh_token: issued2.body.refresh_token,
      client_id: client.client_id,
    });
    assert.equal(refreshed.status, 200);
    assert.notEqual(refreshed.body.refresh_token, issued2.body.refresh_token);
    assert.equal((await mcp(issued2.body.access_token, "tools/list")).status, 401, "the old access token stops working");
    assert.equal((await mcp(refreshed.body.access_token, "tools/list")).status, 200);

    // Replaying the old refresh token looks like theft: the whole connection is revoked.
    const replay = await form("/oauth/token", {
      grant_type: "refresh_token",
      refresh_token: issued2.body.refresh_token,
      client_id: client.client_id,
    });
    assert.equal(replay.body.error, "invalid_grant");
    assert.equal((await mcp(refreshed.body.access_token, "tools/list")).status, 401);
    assert.equal((await buyer.get("/mcp/tokens")).connections.length, 0);
  });

  it("S13.4 the user can disconnect an OAuth tool", async () => {
    const supplier = await register("mcp4", "SUPPLIER");
    const reg = await (
      await fetch(`${BASE}/oauth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ client_name: "Disconnect me", redirect_uris: [REDIRECT] }),
      })
    ).json();
    const verifier = randomBytes(32).toString("base64url");
    const params = {
      client_id: reg.client_id,
      redirect_uri: REDIRECT,
      response_type: "code",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
    };
    const code = new URL((await supplier.post("/oauth/authorize/decision", { ...params, approve: true })).redirectTo).searchParams.get("code")!;
    const issued = await form("/oauth/token", { grant_type: "authorization_code", code, client_id: reg.client_id, code_verifier: verifier });
    assert.equal((await mcp(issued.body.access_token, "tools/list")).status, 200);

    await supplier.del(`/mcp/connections/${reg.client_id}`);
    assert.equal((await mcp(issued.body.access_token, "tools/list")).status, 401);
    const refresh = await form("/oauth/token", { grant_type: "refresh_token", refresh_token: issued.body.refresh_token, client_id: reg.client_id });
    assert.equal(refresh.body.error, "invalid_grant");
  });

  it("S13.5 bad OAuth requests are refused", async () => {
    const bad = await fetch(`${BASE}/oauth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ client_name: "Bad", redirect_uris: ["http://evil.example/cb"] }),
    });
    assert.equal(bad.status, 400);
    assert.equal((await bad.json()).error, "invalid_redirect_uri");

    const reg = await (
      await fetch(`${BASE}/oauth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ client_name: "No PKCE", redirect_uris: [REDIRECT] }),
      })
    ).json();
    const noPkce = await fetch(`${BASE}/oauth/authorize?${new URLSearchParams({ client_id: reg.client_id, redirect_uri: REDIRECT, response_type: "code", state: "s" })}`, {
      redirect: "manual",
    });
    const back = new URL(noPkce.headers.get("location")!);
    assert.equal(back.origin + back.pathname, REDIRECT);
    assert.equal(back.searchParams.get("error"), "invalid_request");

    // An unregistered redirect URI is never redirected to.
    const wrongUri = await fetch(`${BASE}/oauth/authorize?${new URLSearchParams({ client_id: reg.client_id, redirect_uri: "https://evil.example/cb", response_type: "code" })}`, {
      redirect: "manual",
    });
    const shown = new URL(wrongUri.headers.get("location")!);
    assert.equal(shown.pathname, "/oauth/consent");
    assert.ok(shown.searchParams.get("error_description"));
    assert.ok(!shown.searchParams.has("client_id"));
  });

  it("S13.6 admins can't create MCP tokens", async () => {
    const admin = new Session(process.env.ADMIN_EMAIL ?? "admin@agrisync.com");
    const login = await admin.raw("POST", "/auth/login", { email: admin.email, password: process.env.ADMIN_PASSWORD ?? "Password@123" });
    if (!login.ok) return; // admin credentials changed locally: nothing to check
    const r = await admin.raw("POST", "/mcp/tokens", { name: "nope" });
    assert.equal(r.status, 403);
  });
});
