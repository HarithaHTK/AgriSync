import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { describeMobileApp } from "../../dist/assistant/mobile-app.js";

describe("Assistant in the mobile app", () => {
  it("names the app's screens for the role, not the portal's pages", () => {
    assert.match(describeMobileApp("SUPPLIER"), /phone app, not the web portal.*My produce.*harvest and sell crops/s);
    assert.doesNotMatch(describeMobileApp("SELLER"), /My produce|sell crops/);
    assert.match(describeMobileApp("BUYER"), /Under More: .*Orders/);
  });
});
