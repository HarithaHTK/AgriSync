import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { allowedTools, CHAT_DATA_SOURCES, sourcesFor } from "../../dist/assistant/chat-data-sources.js";
import { INSIGHTS_TOOLS } from "../../dist/insights-tools/insights-tools.js";

describe("AI chat data tabs", () => {
  it("puts every insights tool in exactly one tab", () => {
    const placed = CHAT_DATA_SOURCES.flatMap((s) => s.tools);
    assert.equal(new Set(placed).size, placed.length, "a tool is in two tabs");
    assert.deepEqual([...placed].sort(), INSIGHTS_TOOLS.map((t) => t.name).sort());
    assert.equal(new Set(CHAT_DATA_SOURCES.map((s) => s.key)).size, CHAT_DATA_SOURCES.length, "duplicate key");
  });

  it("gives Produce to suppliers only, and admins no tabs", () => {
    const keys = (role: string) => sourcesFor(role as never).map((s) => s.key);
    assert.ok(keys("SUPPLIER").includes("produce"));
    assert.ok(!keys("SELLER").includes("produce"));
    assert.ok(!keys("BUYER").includes("produce"));
    assert.deepEqual(keys("ADMIN"), []);
  });

  it("allows only the tools of tabs that are on", () => {
    const all = allowedTools("SELLER", []);
    assert.ok(all.includes("get_market_insights") && !all.includes("list_my_produce_plans"));
    const noMarket = allowedTools("SELLER", ["market"]);
    for (const t of ["get_market_insights", "list_market_demands", "list_market_offers"]) assert.ok(!noMarket.includes(t), t);
    assert.ok(noMarket.includes("get_business_finance"));
    assert.deepEqual(allowedTools("SUPPLIER", CHAT_DATA_SOURCES.map((s) => s.key)), []);
    assert.deepEqual(allowedTools("ADMIN", []), []);
  });
});
