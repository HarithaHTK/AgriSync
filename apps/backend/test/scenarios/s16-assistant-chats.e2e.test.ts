/**
 * S16 – Saved AI chats (the portal's AI chat page): up to 5 per user, kept on the server so they can be continued
 * later, each closed once it reaches its token limit. Without Gemini configured, sending a message answers 503; with it
 * configured the live turn is checked too.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { as, BASE, race, Session, sql } from "../support/api.ts";

const MISSING = "00000000-0000-4000-8000-000000000000";

/** Starts a user with no saved chats. */
async function fresh(role: "buyer" | "seller" | "supplier", n: number): Promise<Session> {
  const s = await as(role, n);
  await sql(`DELETE FROM assistant_chats WHERE user_id = (SELECT id FROM users WHERE email = $1)`, [s.email]);
  return s;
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

describe("S16 Saved AI chats", () => {
  it("S16.1 requires a signed-in user", async () => {
    for (const [method, path] of [
      ["GET", "/assistant/chats"],
      ["POST", "/assistant/chats"],
      ["GET", `/assistant/chats/${MISSING}`],
      ["PATCH", `/assistant/chats/${MISSING}`],
      ["DELETE", `/assistant/chats/${MISSING}`],
      ["POST", `/assistant/chats/${MISSING}/messages/stream`],
    ]) {
      const res = await fetch(`${BASE}${path}`, { method, headers: { "content-type": "application/json" }, body: ["POST", "PATCH"].includes(method) ? "{}" : undefined });
      assert.equal(res.status, 401, `${method} ${path}`);
    }
  });

  it("S16.2 creates, lists, renames and deletes chats", async () => {
    const seller = await fresh("seller", 2);
    const empty = await seller.get("/assistant/chats");
    assert.deepEqual(empty.chats, []);
    assert.equal(empty.maxChats, 5);
    assert.ok(empty.tokenLimit > 0);

    const a = await seller.post("/assistant/chats", {});
    assert.equal(a.title, "New chat");
    assert.deepEqual(a.messages, []);
    assert.equal(a.tokensUsed, 0);
    assert.equal(a.limitReached, false);
    const b = await seller.post("/assistant/chats", { title: "Season plan" });
    assert.equal(b.title, "Season plan");

    const renamed = await seller.patch(`/assistant/chats/${a.id}`, { title: "Carrot prices" });
    assert.equal(renamed.title, "Carrot prices");
    // Most recently changed first.
    assert.deepEqual((await seller.get("/assistant/chats")).chats.map((c: any) => c.id), [a.id, b.id]);
    assert.equal((await seller.get(`/assistant/chats/${a.id}`)).title, "Carrot prices");

    assert.equal((await seller.raw("DELETE", `/assistant/chats/${a.id}`)).status, 204);
    assert.equal((await seller.raw("GET", `/assistant/chats/${a.id}`)).status, 404);
    assert.deepEqual((await seller.get("/assistant/chats")).chats.map((c: any) => c.id), [b.id]);
  });

  it("S16.3 allows at most 5 chats, even when created at once", async () => {
    const seller = await fresh("seller", 2);
    const results = await race(...Array.from({ length: 7 }, () => () => seller.raw("POST", "/assistant/chats", {})));
    assert.equal(results.filter((r) => r.status === 201).length, 5);
    assert.ok(results.filter((r) => r.status !== 201).every((r) => r.status === 409));
    assert.equal((await seller.raw("POST", "/assistant/chats", {})).status, 409);
    assert.equal((await seller.get("/assistant/chats")).chats.length, 5);
    // Deleting one makes room again.
    const [first] = (await seller.get("/assistant/chats")).chats;
    await seller.del(`/assistant/chats/${first.id}`);
    assert.equal((await seller.raw("POST", "/assistant/chats", {})).status, 201);
  });

  it("S16.4 keeps chats private to their owner", async () => {
    const seller = await fresh("seller", 2);
    const buyer = await fresh("buyer", 2);
    const chat = await seller.post("/assistant/chats", {});
    assert.equal((await buyer.raw("GET", `/assistant/chats/${chat.id}`)).status, 404);
    assert.equal((await buyer.raw("PATCH", `/assistant/chats/${chat.id}`, { title: "mine" })).status, 404);
    assert.equal((await buyer.raw("DELETE", `/assistant/chats/${chat.id}`)).status, 404);
    assert.equal((await buyer.raw("POST", `/assistant/chats/${chat.id}/messages/stream`, { text: "hi" })).status, 404);
    assert.deepEqual((await buyer.get("/assistant/chats")).chats, []);
  });

  it("S16.5 validates ids, titles and messages", async () => {
    const seller = await fresh("seller", 2);
    const chat = await seller.post("/assistant/chats", {});
    assert.equal((await seller.raw("GET", "/assistant/chats/not-a-uuid")).status, 400);
    for (const body of [{ title: "" }, { title: "x".repeat(81) }, { title: 5 }, { title: "ok", extra: true }]) {
      assert.equal((await seller.raw("POST", "/assistant/chats", body)).status, 400, JSON.stringify(body));
    }
    assert.equal((await seller.raw("PATCH", `/assistant/chats/${chat.id}`, {})).status, 400);
    for (const body of [{}, { text: "" }, { text: "   " }, { text: "x".repeat(4001) }]) {
      assert.equal((await seller.raw("POST", `/assistant/chats/${chat.id}/messages/stream`, body)).status, 400, JSON.stringify(body).slice(0, 40));
    }
  });

  it("S16.6 closes a chat that has reached its limit", async () => {
    const seller = await fresh("seller", 2);
    const chat = await seller.post("/assistant/chats", {});
    await sql(`UPDATE assistant_chats SET limit_reached_at = now(), tokens_used = 999999999 WHERE id = $1`, [chat.id]);
    const got = await seller.get(`/assistant/chats/${chat.id}`);
    assert.equal(got.limitReached, true);
    const enabled = (await seller.get<{ enabled: boolean }>("/assistant/status")).enabled;
    const sent = await seller.raw("POST", `/assistant/chats/${chat.id}/messages/stream`, { text: "hi" });
    assert.equal(sent.status, enabled ? 409 : 503);
    if (enabled) assert.match(sent.body.message, /maximum length/);
  });

  it("S16.7 chats and saves the conversation (or says the assistant is off)", async (t) => {
    const seller = await fresh("seller", 2);
    const chat = await seller.post("/assistant/chats", {});
    if (!(await seller.get<{ enabled: boolean }>("/assistant/status")).enabled) {
      assert.equal((await seller.raw("POST", `/assistant/chats/${chat.id}/messages/stream`, { text: "hi" })).status, 503);
      t.diagnostic("Gemini isn't configured on the backend: checked the off state only.");
      return;
    }
    const res = await seller.raw<string>("POST", `/assistant/chats/${chat.id}/messages/stream`, { text: "Which products are short in the market right now?" });
    assert.equal(res.status, 200);
    const events = sseEvents(res.body);
    const done = events.at(-1);
    assert.equal(done?.event, "done", JSON.stringify(done));
    assert.ok(done.data.reply.length > 0);
    assert.ok(done.data.tokensUsed > 0);
    assert.equal(done.data.limitReached, false);

    const saved = await seller.get(`/assistant/chats/${chat.id}`);
    assert.deepEqual(saved.messages.map((m: any) => m.role), ["user", "model"]);
    assert.equal(saved.messages[1].text, done.data.reply);
    assert.equal(saved.tokensUsed, done.data.tokensUsed);
    assert.notEqual(saved.title, "New chat");
  });
  it("S16.8 lets the user choose which data tabs a chat may read", async () => {
    const seller = await fresh("seller", 2);
    const supplier = await fresh("supplier", 1);
    const keys = async (s: Session) => (await s.get("/assistant/chats")).dataSources.map((d: any) => d.key);
    const sellerKeys = await keys(seller);
    assert.ok(sellerKeys.includes("market") && !sellerKeys.includes("produce"), sellerKeys.join(","));
    assert.ok((await keys(supplier)).includes("produce"));

    const chat = await seller.post("/assistant/chats", { disabledSources: ["business", "business"] });
    assert.deepEqual(chat.disabledSources, ["business"]);
    const updated = await seller.patch(`/assistant/chats/${chat.id}`, { disabledSources: ["market", "weather"] });
    assert.deepEqual(updated.disabledSources, ["market", "weather"]);
    assert.equal(updated.title, chat.title);
    assert.deepEqual((await seller.get(`/assistant/chats/${chat.id}`)).disabledSources, ["market", "weather"]);
    assert.deepEqual((await seller.patch(`/assistant/chats/${chat.id}`, { disabledSources: [] })).disabledSources, []);

    for (const body of [{}, { disabledSources: ["nope"] }, { disabledSources: "market" }, { disabledSources: [1] }]) {
      assert.equal((await seller.raw("PATCH", `/assistant/chats/${chat.id}`, body)).status, 400, JSON.stringify(body));
    }
    assert.equal((await seller.raw("POST", "/assistant/chats", { disabledSources: ["nope"] })).status, 400);
  });

  it("S16.9 never reads a tab that's turned off (when the assistant is on)", async (t) => {
    const seller = await fresh("seller", 2);
    if (!(await seller.get<{ enabled: boolean }>("/assistant/status")).enabled) {
      t.diagnostic("Gemini isn't configured on the backend: skipped.");
      return;
    }
    const chat = await seller.post("/assistant/chats", { disabledSources: ["market"] });
    const res = await seller.raw<string>("POST", `/assistant/chats/${chat.id}/messages/stream`, { text: "Using my market data, which products are short in the market right now?" });
    assert.equal(res.status, 200);
    const done = sseEvents(res.body).at(-1);
    assert.equal(done?.event, "done");
    for (const tool of ["get_market_insights", "list_market_demands", "list_market_offers"]) {
      assert.ok(!done.data.toolsUsed.includes(tool), `read ${tool} with Market off`);
    }
  });
});
