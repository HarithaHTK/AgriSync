/** Unit tests for selling a crop before harvest (run after `nest build`). */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { planHeadroomMilli, planPromisedMilli, planRiskOf, isPreHarvest } from "../../dist/produce-plans/plan-capacity.js";

const offer = (id: string, status: string, quantity: number, taken: number) => ({ id, status, quantity, taken });

describe("plan capacity", () => {
  it("open and draft offers promise their whole quantity; closed ones only what was taken", () => {
    const offers = [offer("a", "OPEN", 200, 50), offer("b", "DRAFT", 100, 0), offer("c", "CLOSED", 300, 120)];
    assert.equal(planPromisedMilli(offers), 420_000);
  });

  it("headroom is the expected harvest minus every other offer's promise", () => {
    const offers = [offer("a", "OPEN", 400, 0)];
    assert.equal(planHeadroomMilli(500, offers), 100_000);
    assert.equal(planHeadroomMilli(500, offers, "a"), 500_000, "an offer being edited doesn't count against itself");
    assert.equal(planHeadroomMilli(300, offers), 0, "never below 0");
  });

  it("works in thousandths, so 0.1 + 0.2 kg fits 0.3 kg exactly", () => {
    assert.equal(planHeadroomMilli(0.3, [offer("a", "OPEN", 0.1, 0), offer("b", "OPEN", 0.2, 0)]), 0);
  });
});

describe("plan risk", () => {
  const offers = [{ taken: 300 }, { taken: 100 }];
  it("a failed crop with deals on it is FAILED; with no deals there is nothing at risk", () => {
    assert.equal(planRiskOf({ status: "FAILED", harvestedQuantity: null }, offers), "FAILED");
    assert.equal(planRiskOf({ status: "FAILED", harvestedQuantity: null }, [{ taken: 0 }]), null);
  });
  it("a harvest below what was sold is a SHORTFALL; enough harvest is not", () => {
    assert.equal(planRiskOf({ status: "HARVESTED", harvestedQuantity: 350 }, offers), "SHORTFALL");
    assert.equal(planRiskOf({ status: "HARVESTED", harvestedQuantity: 400 }, offers), null);
  });
  it("growing crops are pre-harvest and not at risk", () => {
    assert.equal(planRiskOf({ status: "GROWING", harvestedQuantity: null }, offers), null);
    assert.ok(isPreHarvest("PLANTED") && !isPreHarvest("HARVESTED"));
  });
});
