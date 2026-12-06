import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestException, ServiceUnavailableException } from "@nestjs/common";
import {
  errorMessage,
  INSIGHTS_TOOLS,
  isInsightsTool,
  toolJsonSchema,
} from "../../dist/insights-tools/insights-tools.js";
import { geminiOptions } from "../../dist/assistant/gemini.service.js";

const config = (over: Record<string, unknown> = {}) => ({
  vertex: false,
  project: null,
  location: "global",
  credentialsJson: null,
  apiKey: null,
  model: "gemini-3.8-flash",
  briefCacheMinutes: 30,
  ...over,
});

describe("Insights tools for AI", () => {
  it("lists the twelve read-only tools", () => {
    assert.deepEqual(
      INSIGHTS_TOOLS.map((t) => t.name),
      [
        "get_business_finance",
        "get_stock_insights",
        "list_stock_lots",
        "get_market_insights",
        "list_market_demands",
        "list_market_offers",
        "list_my_orders",
        "list_my_offers",
        "list_my_requests",
        "list_my_produce_plans",
        "get_weather",
        "get_flood_warnings",
      ],
    );
    assert.ok(isInsightsTool("get_weather"));
    assert.ok(!isInsightsTool("delete_everything"));
  });

  it("puts the selling tools on the Selling tab", () => {
    const selling = INSIGHTS_TOOLS.filter((t) => t.tab === "Selling").map((t) => t.name);
    assert.deepEqual(selling, ["list_my_orders", "list_my_offers", "list_my_requests", "list_my_produce_plans"]);
  });

  it("gives JSON Schema for tools with input and none for the rest", () => {
    assert.equal(toolJsonSchema("get_business_finance"), undefined);
    const lots = toolJsonSchema("list_stock_lots");
    assert.equal(lots.type, "object");
    assert.deepEqual(lots.properties.view.enum, ["IN_STOCK", "HISTORY"]);
    assert.equal(lots.$schema, undefined);
    assert.deepEqual(toolJsonSchema("get_weather").properties.view.enum, ["mine", "traders", "market", "country"]);
    const offers = toolJsonSchema("list_market_offers");
    assert.deepEqual(offers.properties.availability.enum, ["now", "upcoming"]);
    assert.equal(offers.properties.limit.maximum, 100);
    assert.equal(offers.properties.product.type, "string");
    assert.deepEqual(Object.keys(toolJsonSchema("list_market_demands").properties).sort(), ["limit", "product"]);
    assert.deepEqual(toolJsonSchema("list_my_orders").properties.status.enum, ["IN_PROGRESS", "READY", "DELIVERED", "CANCELLED"]);
    const requests = toolJsonSchema("list_my_requests");
    assert.deepEqual(requests.properties.side.enum, ["selling", "buying"]);
    assert.deepEqual(requests.properties.place.enum, ["market", "off_market"]);
    assert.ok(requests.properties.status.enum.includes("PENDING"));
    assert.deepEqual(Object.keys(toolJsonSchema("list_my_produce_plans").properties).sort(), ["limit", "product"]);
  });

  it("turns HTTP errors into readable messages and ignores others", () => {
    assert.equal(errorMessage(new ServiceUnavailableException("Flood data isn't enabled yet.")), "Flood data isn't enabled yet.");
    assert.equal(errorMessage(new BadRequestException(["a.", "b."])), "a. b.");
    assert.equal(errorMessage(new Error("boom")), null);
  });
});

describe("Gemini configuration", () => {
  it("is off without Vertex AI or an API key", () => {
    assert.equal(geminiOptions(config()), null);
  });

  it("uses the Gemini API key when Vertex AI is off", () => {
    assert.deepEqual(geminiOptions(config({ apiKey: "k" })), { apiKey: "k" });
  });

  it("prefers Vertex AI with Application Default Credentials", () => {
    assert.deepEqual(geminiOptions(config({ vertex: true, project: "p", apiKey: "k" })), { vertexai: true, location: "global", project: "p" });
  });

  it("reads a service-account key and its project for Vertex AI", () => {
    const key = { type: "service_account", project_id: "from-key", client_email: "a@b", private_key: "x" };
    const options = geminiOptions(config({ vertex: true, location: "asia-south1", credentialsJson: JSON.stringify(key) }));
    assert.equal(options.project, "from-key");
    assert.equal(options.location, "asia-south1");
    assert.deepEqual(options.googleAuthOptions.credentials, key);
  });
});
