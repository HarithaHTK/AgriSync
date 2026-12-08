import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pageContext } from "../../dist/assistant/page-context.js";
import { describePage, today } from "../../dist/assistant/assistant.service.js";

describe("Assistant page context", () => {
  it("knows each portal's dashboard", () => {
    for (const path of ["/dashboard", "/seller", "/supplier/", "/seller?x=1"]) {
      const page = pageContext(path);
      assert.equal(page?.title, "Dashboard", path);
      assert.ok(page.tools.includes("get_market_insights"));
    }
  });

  it("maps insights tabs to the matching tools", () => {
    assert.deepEqual(pageContext("/seller/insights/market")?.tools, ["get_market_insights"]);
    assert.deepEqual(pageContext("/dashboard/insights/business")?.tools, ["get_business_finance"]);
    assert.deepEqual(pageContext("/supplier/insights/weather")?.tools, ["get_weather", "get_flood_warnings"]);
  });

  it("maps the Selling pages to the selling tools", () => {
    assert.deepEqual(pageContext("/seller/produce")?.tools, ["list_stock_lots", "get_stock_insights", "list_my_offers"]);
    assert.deepEqual(pageContext("/dashboard/orders")?.tools, ["list_my_orders", "get_business_finance"]);
    assert.deepEqual(pageContext("/supplier/requests")?.tools, ["list_my_requests"]);
    assert.deepEqual(pageContext("/supplier/my-produce")?.tools, ["list_my_produce_plans", "list_my_offers", "get_market_insights"]);
    assert.ok(pageContext("/seller/orders/abc")?.tools.includes("list_my_orders"));
  });

  it("reads ids from detail pages and prefers them over the list page", () => {
    const page = pageContext("/seller/orders/7d3c1a2b-0000-4000-8000-000000000000");
    assert.equal(page?.title, "Order details");
    assert.deepEqual(page?.params, { orderId: "7d3c1a2b-0000-4000-8000-000000000000" });
    assert.equal(pageContext("/seller/orders")?.title, "Orders");
  });

  it("treats the buyer market and the seller/supplier feed as the marketplace", () => {
    assert.equal(pageContext("/dashboard/market")?.title, "Market");
    assert.equal(pageContext("/seller/feed")?.title, "Market");
    assert.deepEqual(pageContext("/supplier/feed")?.tools, ["list_market_demands", "list_market_offers", "get_market_insights"]);
  });

  it("knows admin pages", () => {
    assert.equal(pageContext("/admin")?.title, "Users");
    assert.equal(pageContext("/admin/health")?.title, "System health");
  });

  it("returns null for public, unknown or missing paths", () => {
    for (const path of ["/", "/login", "/oauth/consent", "/seller/nope", "/seller/orders/a/b", "", undefined, null]) {
      assert.equal(pageContext(path), null, String(path));
    }
  });

  it("describes the page for the system instruction", () => {
    assert.match(describePage(pageContext("/seller/orders/abc")), /"Order details" page \(orderId=abc\)/);
    assert.match(describePage(pageContext("/seller/insights/market")), /get_market_insights/);
    assert.match(describePage(null), /doesn't know/);
  });

  it("gives today's date in Sri Lanka time", () => {
    // 20:00 UTC on 5 Dec is 01:30 on 6 Dec in Colombo (UTC+5:30).
    assert.equal(today(new Date("2026-12-05T20:00:00Z")), "Sunday, 6 December 2026");
  });
});
