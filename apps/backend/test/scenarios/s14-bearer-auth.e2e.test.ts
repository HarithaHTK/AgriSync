/**
 * S14 – Signing in two ways: the portal's cookie and the mobile app's bearer token. Uses freshly registered
 * accounts so demo users are never modified.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BASE, Session, sql } from "../support/api.ts";

const PW = "Bearer@12345";
const NEW_PW = "Bearer@67890";

const email = (p: string) => `${p}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}@test.com`;
const registerBody = (e: string, extra: object = {}) => ({
  firstName: "Bea",
  lastName: "Rer",
  email: e,
  password: PW,
  confirmPassword: PW,
  accountType: "SUPPLIER",
  ...extra,
});

async function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, setCookie: res.headers.get("set-cookie"), body: text ? JSON.parse(text) : null };
}

async function get(path: string, token?: string) {
  const res = await fetch(BASE + path, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

describe("S14 bearer tokens", () => {
  it("S14.1 the portal gets a cookie and no token; the app gets a token and no cookie", async () => {
    const e = email("b1");
    const web = await post("/auth/register", registerBody(e));
    assert.equal(web.status, 201);
    assert.ok(web.setCookie?.startsWith("agrisync_session="));
    assert.equal(web.body.token, undefined);
    assert.equal(web.body.expiresAt, undefined);

    const webLogin = await post("/auth/login", { email: e, password: PW });
    assert.ok(webLogin.setCookie);
    assert.equal(webLogin.body.token, undefined);

    const app = await post("/auth/login", { email: e, password: PW, client: "MOBILE" });
    assert.equal(app.status, 200);
    assert.equal(app.setCookie, null);
    assert.equal(typeof app.body.token, "string");
    const days = (Date.parse(app.body.expiresAt) - Date.now()) / 86_400_000;
    assert.ok(days > 29 && days <= 30, `mobile session lasts ${days} days`);
  });

  it("S14.2 registering from the app returns a token that works", async () => {
    const e = email("b2");
    const r = await post("/auth/register", registerBody(e, { client: "MOBILE" }));
    assert.equal(r.status, 201);
    assert.equal(r.setCookie, null);
    const me = await get("/auth/me", r.body.token);
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, e);
    assert.equal(me.body.token, undefined);
  });

  it("S14.3 bad or missing tokens and MCP tokens are refused", async () => {
    assert.equal((await get("/auth/me")).status, 401);
    assert.equal((await get("/auth/me", "not-a-token")).status, 401);

    const s = new Session(email("b3"));
    await s.post("/auth/register", registerBody(s.email));
    const mcp = await s.post("/mcp/tokens", { name: "bearer test" });
    assert.match(mcp.token, /^agsk_/);
    assert.equal((await get("/auth/me", mcp.token)).status, 401);
    assert.equal((await get("/products", mcp.token)).status, 401);
  });

  it("S14.4 sign-out revokes the token", async () => {
    const e = email("b4");
    const r = await post("/auth/register", registerBody(e, { client: "MOBILE" }));
    const out = await post("/auth/logout", {}, bearer(r.body.token));
    assert.equal(out.status, 204);
    assert.equal((await get("/auth/me", r.body.token)).status, 401);
  });

  it("S14.5 changing the password keeps this token and signs out the others", async () => {
    const e = email("b5");
    const a = (await post("/auth/register", registerBody(e, { client: "MOBILE" }))).body.token;
    const b = (await post("/auth/login", { email: e, password: PW, client: "MOBILE" })).body.token;
    const c = await post("/auth/me/password", { currentPassword: PW, newPassword: NEW_PW, confirmPassword: NEW_PW }, bearer(a));
    assert.equal(c.status, 204);
    assert.equal((await get("/auth/me", a)).status, 200);
    assert.equal((await get("/auth/me", b)).status, 401);
  });

  it("S14.6 a token in the second half of its life is renewed", async () => {
    const e = email("b6");
    const token = (await post("/auth/register", registerBody(e, { client: "MOBILE" }))).body.token;
    await sql(`UPDATE sessions SET expires_at = now() + interval '5 days' WHERE user_id = (SELECT id FROM users WHERE email = $1)`, [e]);
    assert.equal((await get("/auth/me", token)).status, 200);
    const [row] = await sql(
      `SELECT extract(epoch FROM expires_at - now()) / 86400 AS days FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = $1)`,
      [e],
    );
    assert.ok(Number(row.days) > 29, `renewed to ${row.days} days`);
  });

  it("S14.7 the cookie still works and does not renew", async () => {
    const s = new Session(email("b7"));
    await s.post("/auth/register", registerBody(s.email));
    await sql(`UPDATE sessions SET expires_at = now() + interval '1 day' WHERE user_id = (SELECT id FROM users WHERE email = $1)`, [s.email]);
    assert.equal((await s.get("/auth/me")).user.email, s.email);
    const [row] = await sql(
      `SELECT extract(epoch FROM expires_at - now()) / 86400 AS days FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = $1)`,
      [s.email],
    );
    assert.ok(Number(row.days) < 2);
  });
});
