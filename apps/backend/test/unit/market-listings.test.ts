import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compactDemand, compactOffer, demandListing, filterAndLimit, offerListing } from "../../dist/insights-tools/market-listings.js";

const demand = (over: Record<string, unknown> = {}) => ({
  id: "post-1",
  demandId: "d-1",
  events: [{ id: "e", kind: "CREATED" }],
  source: "BUYER",
  postedBy: { firstName: "Nimal", lastName: "Perera" },
  product: "Carrots",
  category: "Vegetables",
  unit: "kg",
  quantity: 100,
  remaining: 60,
  period: "WEEKLY",
  periodStart: "2026-12-07",
  periodEnd: "2026-12-13",
  dueDate: "2026-12-10",
  portions: [
    { id: "p1", dueDate: "2026-12-08", quantity: 40, remaining: 0 },
    { id: "p2", dueDate: "2026-12-10", quantity: 60, remaining: 60 },
  ],
  notes: "x".repeat(300),
  ...over,
});

const offer = (over: Record<string, unknown> = {}) => ({
  id: "offer-1",
  posterId: "u-2",
  requests: [{ id: "r" }],
  fromLot: { id: "lot" },
  postedBy: { firstName: "Kamala", lastName: "Silva" },
  posterRole: "SUPPLIER",
  product: "Tomatoes",
  category: "Vegetables",
  unit: "kg",
  available: 40,
  unitPrice: 180,
  availableFrom: "2026-12-07",
  availableUntil: null,
  upcoming: false,
  expired: false,
  location: "Dambulla",
  pendingRequests: 1,
  ...over,
});

describe("Market listings for AI", () => {
  it("compacts a demand post without ids or history", () => {
    const d = compactDemand(demand());
    assert.equal(d.postedBy, "Nimal P.");
    assert.equal(d.from, "buyer demand");
    assert.deepEqual(d.nextPortions, [{ dueDate: "2026-12-10", remaining: 60 }]);
    assert.equal(d.notes.length, 200);
    for (const key of ["id", "demandId", "events", "portions"]) assert.ok(!(key in d), key);
    assert.equal(compactDemand(demand({ source: "SELLER" })).from, "seller order");
  });

  it("compacts an offer without ids, requests or lot details", () => {
    const o = compactOffer(offer());
    assert.equal(o.unitPriceLkr, 180);
    assert.equal(o.from, "supplier");
    assert.equal(o.postedBy, "Kamala S.");
    for (const key of ["id", "posterId", "requests", "fromLot", "unitPrice"]) assert.ok(!(key in o), key);
  });

  it("filters by product (any case) and limits, keeping the matched total", () => {
    const rows = [{ product: "Red Carrots" }, { product: "carrots" }, { product: "Beans" }];
    assert.deepEqual(filterAndLimit(rows, "CARROT", 1), { total: 2, shown: 1, items: [{ product: "Red Carrots" }] });
    assert.equal(filterAndLimit(rows).total, 3);
    assert.equal(filterAndLimit(rows, "  ").total, 3);
    assert.equal(filterAndLimit(rows, undefined, 999).shown, 3);
  });

  it("leaves out filled demands and expired or sold-out offers", () => {
    assert.equal(demandListing([demand(), demand({ remaining: 0 })]).total, 1);
    const listing = offerListing([offer(), offer({ expired: true }), offer({ available: 0 })]);
    assert.equal(listing.total, 1);
    assert.equal(listing.offers[0].product, "Tomatoes");
  });
});
