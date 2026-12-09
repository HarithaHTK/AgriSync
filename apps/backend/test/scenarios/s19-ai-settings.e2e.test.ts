/**
 * S19 – Manage AI and the admin dashboard: an admin switches AI off for everyone, or one feature at a time, and the
 * backend enforces it. Every switch is put back on afterwards. Skipped if the admin login changed.
 * Checks that need Gemini only run when the server has it configured.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { BASE, Session } from "../support/api.ts";

const PW = "AiSwitch@12345";
const ALL_ON = { aiEnabled: true, mcpEnabled: true, briefsEnabled: true, chatEnabled: true, assistantEnabled: true };

async function register(prefix: string, accountType = "SELLER"): Promise<Session> {
  const email = `${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}@test.com`;
  const s = new Session(email);
  await s.post("/auth/register", { firstName: "Ari", lastName: "Grower", email, password: PW, confirmPassword: PW, accountType });
  return s;
}

/** Status of an MCP initialize call with this token. */
async function mcpStatus(token: string): Promise<number> {
  const res = await fetch(`${BASE}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${token}` },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "s19", version: "1" } },
    }),
  });
  await res.text();
  return res.status;
}

describe("S19 manage AI", () => {
  const admin = new Session(process.env.ADMIN_EMAIL ?? "admin@agrisync.com");
  let adminOk = false;
  let user: Session;

  before(async () => {
    const r = await admin.raw("POST", "/auth/login", { email: admin.email, password: process.env.ADMIN_PASSWORD ?? "Password@123" });
    adminOk = r.ok;
    user = await register("ai");
  });

  after(async () => {
    if (adminOk) await admin.patch("/admin/ai-settings", ALL_ON);
  });

  it("S19.1 only admins see the AI settings and the dashboard", async (t) => {
    if (!adminOk) return t.skip("admin credentials changed locally");
    assert.equal((await user.raw("GET", "/admin/ai-settings")).status, 403);
    assert.equal((await user.raw("PATCH", "/admin/ai-settings", { aiEnabled: false })).status, 403);
    assert.equal((await user.raw("GET", "/admin/dashboard")).status, 403);
    assert.equal((await admin.raw("PATCH", "/admin/ai-settings", { aiEnabled: "no" })).status, 400);
    assert.equal((await admin.raw("PATCH", "/admin/ai-settings", { chatEnabled: null })).status, 400);
  });

  it("S19.2 MCP off pauses tokens and blocks new ones; back on, the same token works", async (t) => {
    if (!adminOk) return t.skip("admin credentials changed locally");
    await admin.patch("/admin/ai-settings", ALL_ON);
    const { token } = await user.post("/mcp/tokens", { name: "Claude Code", expiresInDays: 30 });
    assert.equal(await mcpStatus(token), 200);

    const off = await admin.patch("/admin/ai-settings", { mcpEnabled: false });
    assert.equal(off.mcpEnabled, false);
    assert.equal(off.effective.mcp, false);
    assert.ok(off.updatedBy, "who changed it is recorded");
    assert.equal(await mcpStatus(token), 503);
    assert.equal((await user.raw("POST", "/mcp/tokens", { name: "Another", expiresInDays: 30 })).status, 503);
    assert.equal((await user.get("/assistant/status")).mcp, false);

    await admin.patch("/admin/ai-settings", { mcpEnabled: true });
    assert.equal(await mcpStatus(token), 200, "paused, not revoked");
    assert.equal((await user.get("/assistant/status")).mcp, true);
  });

  it("S19.3 chat, briefs and the assistant switch off one at a time", async (t) => {
    if (!adminOk) return t.skip("admin credentials changed locally");
    await admin.patch("/admin/ai-settings", { ...ALL_ON, chatEnabled: false, briefsEnabled: false, assistantEnabled: false });
    const status = await user.get("/assistant/status");
    assert.deepEqual([status.enabled, status.briefs, status.chat, status.mcp], [false, false, false, true], "MCP stays on");

    const chats = await user.raw("GET", "/assistant/chats");
    assert.equal(chats.status, 503);
    assert.match(JSON.stringify(chats.body), status.configured ? /turned off by an administrator/ : /isn't set up/);
    assert.equal((await user.raw("GET", "/assistant/brief")).status, 503);
    assert.equal((await user.raw("POST", "/assistant/chat", { message: "hi", path: "/seller" })).status, 503);
    assert.equal((await new Session("anon").raw("GET", "/assistant/chats")).status, 401, "sign-in is checked first");

    await admin.patch("/admin/ai-settings", { chatEnabled: true });
    if (status.configured) assert.ok((await user.raw("GET", "/assistant/chats")).ok, "chat is back");
  });

  it("S19.4 the master switch turns every AI feature off, and back on", async (t) => {
    if (!adminOk) return t.skip("admin credentials changed locally");
    const off = await admin.patch("/admin/ai-settings", { ...ALL_ON, aiEnabled: false });
    assert.deepEqual(
      [off.effective.assistant, off.effective.chat, off.effective.briefs, off.effective.mcp],
      [false, false, false, false],
    );
    assert.equal(off.mcpEnabled, true, "feature switches keep their own value under the master switch");
    const status = await user.get("/assistant/status");
    assert.deepEqual([status.enabled, status.briefs, status.chat, status.mcp], [false, false, false, false]);

    const on = await admin.patch("/admin/ai-settings", { aiEnabled: true });
    assert.equal(on.effective.mcp, true);
    assert.equal(on.effective.chat, on.effective.configured);
  });

  it("S19.5 the dashboard counts users, AI and marketplace activity", async (t) => {
    if (!adminOk) return t.skip("admin credentials changed locally");
    const d = await admin.get("/admin/dashboard");
    const u = d.users;
    assert.equal(u.total, u.byRole.ADMIN + u.byRole.BUYER + u.byRole.SELLER + u.byRole.SUPPLIER);
    assert.equal(u.total, u.active + u.suspended);
    assert.ok(u.byRole.ADMIN >= 1);
    assert.equal(u.signupsByDay.length, 30);
    assert.equal(u.signupsByDay.reduce((a: number, x: any) => a + x.count, 0), u.newLast30Days);
    assert.ok(u.newLast30Days >= 1, "this run registered a user");
    assert.ok(u.recentSignIns.length >= 1 && u.recentSignIns.length <= 5);
    assert.ok(d.ai.activeMcpTokens >= 1, "S19.2 created a token");
    assert.ok(d.ai.mcpUsers >= 1);
    assert.equal(typeof d.ai.effective.mcp, "boolean");
    const m = d.marketplace;
    assert.equal(m.ordersThisMonth, m.ordersByStatus.IN_PROGRESS + m.ordersByStatus.READY + m.ordersByStatus.DELIVERED + m.ordersByStatus.CANCELLED);
    for (const n of [m.openDemands, m.openOffers, d.ai.savedChats, d.ai.briefsOffUsers]) assert.ok(n >= 0);
  });
});
