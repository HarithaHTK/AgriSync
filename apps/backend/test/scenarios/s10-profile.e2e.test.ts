/**
 * S10 – Profile: a user edits their own name, email and password, and turns AI briefs on or off; role can't be changed.
 * Uses freshly registered accounts so demo users are never modified.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Session } from "../support/api.ts";

const PW = "Profile@12345";

async function register(prefix: string, accountType = "SELLER"): Promise<Session> {
  const email = `${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}@test.com`;
  const s = new Session(email);
  await s.post("/auth/register", { firstName: "Pat", lastName: "Grower", email, password: PW, confirmPassword: PW, accountType });
  return s;
}

describe("S10 profile", () => {
  it("S10.1 a user edits their name", async () => {
    const s = await register("p1");
    const u = await s.patch("/auth/me", { firstName: "  Sam ", lastName: "Field" });
    assert.equal(u.firstName, "Sam");
    assert.equal(u.lastName, "Field");
    assert.equal((await s.get("/auth/me")).user.firstName, "Sam");
  });

  it("S10.2 role can't be changed", async () => {
    const s = await register("p2");
    const r = await s.raw("PATCH", "/auth/me", { role: "ADMIN" });
    assert.equal(r.status, 400);
    assert.equal((await s.get("/auth/me")).user.role, "SELLER");
  });

  it("S10.3 changing email needs the current password and a free address", async () => {
    const [a, b] = await Promise.all([register("p3a"), register("p3b")]);
    const newEmail = `new-${a.email}`;
    assert.equal((await a.raw("PATCH", "/auth/me", { email: newEmail })).status, 400);
    assert.equal((await a.raw("PATCH", "/auth/me", { email: newEmail, currentPassword: "wrong-pass" })).status, 400);
    assert.equal((await a.raw("PATCH", "/auth/me", { email: b.email, currentPassword: PW })).status, 409);
    const u = await a.patch("/auth/me", { email: newEmail.toUpperCase(), currentPassword: PW });
    assert.equal(u.email, newEmail);
  });

  it("S10.4 a password change works for the next login and signs out other sessions", async () => {
    const s = await register("p4");
    const other = new Session(s.email);
    await other.post("/auth/login", { email: s.email, password: PW });
    const next = "Changed@12345";
    assert.equal((await s.raw("POST", "/auth/me/password", { currentPassword: "nope", newPassword: next, confirmPassword: next })).status, 400);
    await s.post("/auth/me/password", { currentPassword: PW, newPassword: next, confirmPassword: next });
    assert.ok((await s.raw("GET", "/auth/me")).ok, "this session stays signed in");
    assert.equal((await other.raw("GET", "/auth/me")).status, 401, "other sessions are signed out");
    const fresh = new Session(s.email);
    assert.equal((await fresh.raw("POST", "/auth/login", { email: s.email, password: PW })).status, 401);
    assert.ok((await fresh.raw("POST", "/auth/login", { email: s.email, password: next })).ok);
  });

  it("S10.5 a user turns AI briefs off and on again", async () => {
    const s = await register("p5");
    assert.equal((await s.get("/auth/me")).user.aiBriefs, true, "on by default");
    const enabled = (await s.get<{ enabled: boolean }>("/assistant/status")).enabled;
    assert.equal((await s.get<{ briefs: boolean }>("/assistant/status")).briefs, enabled);

    assert.equal((await s.raw("PATCH", "/auth/me", { aiBriefs: "x" })).status, 400);
    assert.equal((await s.patch("/auth/me", { aiBriefs: false })).aiBriefs, false);
    assert.equal((await s.get("/auth/me")).user.aiBriefs, false);
    assert.equal((await s.get<{ briefs: boolean }>("/assistant/status")).briefs, false);
    // Other profile edits leave the choice alone.
    assert.equal((await s.patch("/auth/me", { firstName: "Sam" })).aiBriefs, false);

    assert.equal((await s.patch("/auth/me", { aiBriefs: true })).aiBriefs, true);
    assert.equal((await s.get<{ briefs: boolean }>("/assistant/status")).briefs, enabled);
  });

  it("S10.6 a user picks the language AI answers come in", async () => {
    const s = await register("p6");
    assert.equal((await s.get("/auth/me")).user.aiLanguage, "EN", "English by default");

    for (const bad of ["FR", "si", 1, null]) {
      assert.equal((await s.raw("PATCH", "/auth/me", { aiLanguage: bad })).status, 400, String(bad));
    }
    assert.equal((await s.patch("/auth/me", { aiLanguage: "SI" })).aiLanguage, "SI");
    assert.equal((await s.get("/auth/me")).user.aiLanguage, "SI");
    // Other profile edits leave the choice alone.
    assert.equal((await s.patch("/auth/me", { firstName: "Sam", aiBriefs: false })).aiLanguage, "SI");

    assert.equal((await s.patch("/auth/me", { aiLanguage: "TA" })).aiLanguage, "TA");
    assert.equal((await s.patch("/auth/me", { aiLanguage: "EN" })).aiLanguage, "EN");
  });
});
