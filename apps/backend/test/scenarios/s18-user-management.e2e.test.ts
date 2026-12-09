/**
 * S18 – User management: an admin lists accounts, suspends and reactivates them, and invites new users with a role.
 * Uses freshly registered or invited accounts so demo users are never modified. Skipped if the admin login changed.
 */
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { BASE, Session } from "../support/api.ts";

const PW = "Manage@12345";
const unique = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}@test.com`;

async function register(prefix: string, accountType = "SELLER"): Promise<Session> {
  const email = unique(prefix);
  const s = new Session(email);
  await s.post("/auth/register", { firstName: "Pat", lastName: "Grower", email, password: PW, confirmPassword: PW, accountType });
  return s;
}

const login = (email: string, password = PW) => new Session(email).raw("POST", "/auth/login", { email, password });

/** Status of an MCP initialize call with this token. */
async function mcpStatus(token: string): Promise<number> {
  const res = await fetch(`${BASE}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${token}` },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "s18", version: "1" } },
    }),
  });
  await res.text();
  return res.status;
}

describe("S18 user management", () => {
  const admin = new Session(process.env.ADMIN_EMAIL ?? "admin@agrisync.com");
  let adminOk = false;
  let adminId = "";

  before(async () => {
    const r = await admin.raw("POST", "/auth/login", { email: admin.email, password: process.env.ADMIN_PASSWORD ?? "Password@123" });
    adminOk = r.ok;
    if (r.ok) adminId = r.body.user.id;
  });

  const userId = async (s: Session) => (await s.get("/auth/me")).user.id as string;

  it("S18.1 admins list users with access details; others can't", async (t) => {
    if (!adminOk) return t.skip("admin credentials changed locally");
    const s = await register("m1");
    const users = await admin.get("/admin/users");
    const row = users.find((u: any) => u.email === s.email);
    assert.ok(row, "the new user is listed");
    assert.equal(row.suspendedAt, null);
    assert.equal(row.suspendedReason, null);
    assert.ok(row.lastLoginAt, "registering signs in, so the last sign-in is set");
    assert.equal((await s.raw("GET", "/admin/users")).status, 403);
    assert.equal((await s.raw("GET", "/admin/invites")).status, 403);
  });

  it("S18.2 suspending signs the user out, blocks sign-in and MCP; reactivating restores sign-in", async (t) => {
    if (!adminOk) return t.skip("admin credentials changed locally");
    const s = await register("m2");
    const id = await userId(s);
    const { token } = await s.post("/mcp/tokens", { name: "Claude Code", expiresInDays: 30 });
    assert.equal(await mcpStatus(token), 200);

    const suspended = await admin.post(`/admin/users/${id}/suspend`, { reason: "  Unpaid invoices " });
    assert.ok(suspended.suspendedAt);
    assert.equal(suspended.suspendedReason, "Unpaid invoices");

    assert.equal((await s.raw("GET", "/auth/me")).status, 401, "existing session ends");
    const blocked = await login(s.email);
    assert.equal(blocked.status, 403);
    assert.match(JSON.stringify(blocked.body), /suspended/i);
    assert.equal((await login(s.email, "wrong-password")).status, 401, "a wrong password still says nothing about suspension");
    assert.equal(await mcpStatus(token), 401, "MCP token stops working");

    const active = await admin.post(`/admin/users/${id}/reactivate`);
    assert.equal(active.suspendedAt, null);
    assert.equal(active.suspendedReason, null);
    assert.ok((await login(s.email)).ok, "they can sign in again");
    assert.equal(await mcpStatus(token), 401, "revoked MCP tokens stay revoked");
  });

  it("S18.3 an admin can't suspend themselves; a non-admin can't suspend anyone", async (t) => {
    if (!adminOk) return t.skip("admin credentials changed locally");
    assert.equal((await admin.raw("POST", `/admin/users/${adminId}/suspend`, {})).status, 400);
    const [a, b] = await Promise.all([register("m3a"), register("m3b")]);
    assert.equal((await a.raw("POST", `/admin/users/${await userId(b)}/suspend`, {})).status, 403);
  });

  it("S18.4 an invite signs the person up with the invited email and role, once", async (t) => {
    if (!adminOk) return t.skip("admin credentials changed locally");
    const email = unique("m4");
    const { invite, token } = await admin.post("/admin/invites", { email: email.toUpperCase(), firstName: "Ivy", role: "SUPPLIER" });
    assert.equal(invite.email, email);
    assert.equal(invite.role, "SUPPLIER");
    assert.ok(invite.invitedBy);
    assert.ok((await admin.get("/admin/invites")).some((i: any) => i.id === invite.id), "listed as pending");

    const preview = await new Session(email).get(`/auth/invites/${token}`);
    assert.deepEqual([preview.email, preview.firstName, preview.lastName, preview.role], [email, "Ivy", null, "SUPPLIER"]);

    const s = new Session(email);
    assert.equal((await s.raw("POST", `/auth/invites/${token}/accept`, { firstName: "Ivy", lastName: "Grove", password: PW, confirmPassword: "nope" })).status, 400);
    const signedIn = await s.post(`/auth/invites/${token}/accept`, { firstName: "Ivy", lastName: "Grove", password: PW, confirmPassword: PW });
    assert.equal(signedIn.user.email, email);
    assert.equal(signedIn.user.role, "SUPPLIER");
    assert.equal(signedIn.redirectTo, "/supplier");
    assert.ok((await s.raw("GET", "/auth/me")).ok, "signed in by the cookie");

    assert.equal((await new Session(email).raw("GET", `/auth/invites/${token}`)).status, 404, "used invites stop working");
    assert.equal(
      (await new Session(email).raw("POST", `/auth/invites/${token}/accept`, { firstName: "X", lastName: "Y", password: PW, confirmPassword: PW })).status,
      404,
    );
    assert.ok(!(await admin.get("/admin/invites")).some((i: any) => i.id === invite.id), "no longer pending");
  });

  it("S18.5 revoked, replaced and renewed links stop working; existing accounts can't be invited", async (t) => {
    if (!adminOk) return t.skip("admin credentials changed locally");
    const anon = new Session("anon");
    const revoked = await admin.post("/admin/invites", { email: unique("m5a"), role: "BUYER" });
    await admin.del(`/admin/invites/${revoked.invite.id}`);
    assert.equal((await anon.raw("GET", `/auth/invites/${revoked.token}`)).status, 404);

    const email = unique("m5b");
    const first = await admin.post("/admin/invites", { email, role: "BUYER" });
    const second = await admin.post("/admin/invites", { email, role: "SELLER" });
    assert.equal((await anon.raw("GET", `/auth/invites/${first.token}`)).status, 404, "a newer invite replaces the older");
    const renewed = await admin.post(`/admin/invites/${second.invite.id}/renew`);
    assert.equal(renewed.invite.id, second.invite.id);
    assert.equal((await anon.raw("GET", `/auth/invites/${second.token}`)).status, 404, "the old link stops working");
    assert.equal((await anon.get(`/auth/invites/${renewed.token}`)).role, "SELLER");

    const existing = await register("m5c");
    assert.equal((await admin.raw("POST", "/admin/invites", { email: existing.email, role: "BUYER" })).status, 409);
  });

  it("S18.6 bulk suspend, reactivate and delete act per user and skip the admin's own account", async (t) => {
    if (!adminOk) return t.skip("admin credentials changed locally");
    const [a, b] = await Promise.all([register("bulk-a"), register("bulk-b")]);
    const ids = [await userId(a), await userId(b)];
    assert.equal((await a.raw("POST", "/admin/users/bulk/delete", { ids })).status, 403, "admins only");

    const suspended = await admin.post("/admin/users/bulk/suspend", { ids: [...ids, adminId], reason: "Spam" });
    assert.deepEqual(suspended.done.sort(), [...ids].sort(), "both users suspended");
    assert.equal(suspended.failed.length, 1, "not the admin's own account");
    assert.equal(suspended.failed[0].id, adminId);
    assert.equal((await login(a.email)).status, 403, "suspended users can't sign in");
    const rows = (await admin.get("/admin/users")).filter((u: any) => ids.includes(u.id));
    assert.ok(rows.every((u: any) => u.suspendedReason === "Spam"));

    const reactivated = await admin.post("/admin/users/bulk/reactivate", { ids });
    assert.equal(reactivated.done.length, 2);
    assert.equal((await login(a.email)).status, 200);

    assert.equal((await admin.raw("POST", "/admin/users/bulk/delete", { ids: [] })).status, 400, "at least one");
    const deleted = await admin.post("/admin/users/bulk/delete", { ids: [...ids, adminId] });
    assert.equal(deleted.done.length, 2);
    assert.equal(deleted.failed[0].reason, "You can't delete your own account.");
    assert.equal((await login(b.email)).status, 401, "deleted");
  });
});
