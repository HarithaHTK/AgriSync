import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { accountOff, allowedTools, DATA_SOURCES, isToolBlocked, sourceOf, sourcesFor } from "../../dist/insights-tools/data-sources.js";
import { INSIGHTS_TOOLS } from "../../dist/insights-tools/insights-tools.js";

describe("AI data tabs", () => {
  it("puts every insights tool in exactly one tab", () => {
    const placed = DATA_SOURCES.flatMap((s) => s.tools);
    assert.equal(new Set(placed).size, placed.length, "a tool is in two tabs");
    assert.deepEqual([...placed].sort(), INSIGHTS_TOOLS.map((t) => t.name).sort());
    assert.equal(new Set(DATA_SOURCES.map((s) => s.key)).size, DATA_SOURCES.length, "duplicate key");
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
    assert.deepEqual(allowedTools("SUPPLIER", DATA_SOURCES.map((s) => s.key)), []);
    assert.deepEqual(allowedTools("ADMIN", []), []);
  });

  it("blocks a tool when its tab is off for every AI", () => {
    const user = { role: "SELLER", aiDisabledSources: ["market", "produce"] } as never;
    assert.equal(isToolBlocked(user, "list_market_offers"), true);
    assert.equal(isToolBlocked(user, "get_business_finance"), false);
    assert.equal(isToolBlocked(user, "not_a_tool"), false);
    assert.equal(sourceOf("get_flood_warnings")?.key, "weather");
    // Only tabs the role has count.
    assert.deepEqual(accountOff(user).map((s: { key: string }) => s.key), ["market"]);
  });
});
