import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { produceInsights } from "../../dist/produce-plans/produce-insights.js";

const TODAY = "2026-12-07";
let n = 0;
const plan = (over: Record<string, unknown>) => ({
  id: `p${++n}`,
  productId: null,
  product: "Tomatoes",
  category: null,
  unit: "kg",
  expectedQuantity: 100,
  plantingDate: null,
  harvestFrom: "2026-12-20",
  harvestUntil: null,
  location: null,
  notes: null,
  status: "GROWING",
  statusNote: null,
  statusUpdatedAt: null,
  harvestedQuantity: null,
  harvestedAt: null,
  lot: null,
  committed: 0,
  risk: null,
  offers: [],
  createdAt: "",
  updatedAt: "",
  ...over,
});

describe("Produce insights", () => {
  it("is empty without plans, with 8 empty outlook weeks", () => {
    const r = produceInsights([], TODAY);
    assert.deepEqual(r.products, []);
    assert.deepEqual(r.statuses, { PLANNED: 0, PLANTED: 0, GROWING: 0, HARVESTED: 0, FAILED: 0 });
    assert.equal(r.outlook.length, 8);
    assert.equal(r.outlook[0].weekStart, TODAY);
    assert.equal(r.outlook[1].weekStart, "2026-12-14");
    assert.ok(r.outlook.every((w) => w.items.length === 0));
  });

  it("sums each product per unit: growing, committed, uncommitted, on market, harvested, yield, failed, at risk", () => {
    const r = produceInsights(
      [
        plan({ expectedQuantity: 300, committed: 100, harvestFrom: "2026-12-26", offers: [{ status: "OPEN", available: 150 }, { status: "CLOSED", available: 50 }] }),
        plan({ status: "PLANNED", expectedQuantity: 200, committed: 250, harvestFrom: "2026-12-10" }),
        plan({ status: "HARVESTED", expectedQuantity: 400, harvestedQuantity: 300 }),
        plan({ status: "FAILED", risk: "FAILED" }),
        plan({ product: "tomatoes", unit: "crate", expectedQuantity: 5 }),
      ],
      TODAY,
    );
    const kg = r.products.find((p) => p.unit === "kg")!;
    assert.deepEqual(
      { ...kg },
      {
        product: "Tomatoes",
        unit: "kg",
        plans: 4,
        growing: 2,
        harvested: 1,
        failed: 1,
        atRisk: 1,
        expected: 500,
        committed: 350,
        // Over-committed plans don't make uncommitted negative.
        uncommitted: 200,
        onMarket: 150,
        harvestedQuantity: 300,
        yieldPct: 75,
        nextHarvest: "2026-12-10",
      },
    );
    assert.equal(r.products.length, 2, "a different unit is its own row");
    assert.equal(r.products[0].unit, "kg", "most expected first");
    assert.deepEqual(r.statuses, { PLANNED: 1, PLANTED: 0, GROWING: 2, HARVESTED: 1, FAILED: 1 });
  });

  it("puts harvests in their week of the next 8; overdue ones in the first, later ones nowhere", () => {
    const r = produceInsights(
      [
        plan({ harvestFrom: "2026-12-01", expectedQuantity: 10, committed: 4 }),
        plan({ harvestFrom: "2026-12-13", expectedQuantity: 20 }),
        plan({ harvestFrom: "2026-12-14", expectedQuantity: 30 }),
        plan({ harvestFrom: "2027-01-31", expectedQuantity: 40 }),
        plan({ harvestFrom: "2027-02-01", expectedQuantity: 50 }),
        plan({ status: "HARVESTED", harvestFrom: "2026-12-08", harvestedQuantity: 1 }),
      ],
      TODAY,
    );
    assert.deepEqual(r.outlook[0].items, [{ product: "Tomatoes", unit: "kg", expected: 30, committed: 4 }]);
    assert.equal(r.outlook[1].items[0].expected, 30);
    assert.equal(r.outlook[7].weekStart, "2027-01-25");
    assert.equal(r.outlook[7].items[0].expected, 40);
    assert.equal(r.outlook.reduce((n, w) => n + w.items.reduce((m, i) => m + i.expected, 0), 0), 100);
  });
});
