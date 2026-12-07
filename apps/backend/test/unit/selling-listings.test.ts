import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { myOfferListing, orderListing, planListing, requestListing } from "../../dist/insights-tools/selling-listings.js";

const order = (over: Record<string, unknown> = {}) => ({
  id: "order-1",
  requestId: "req-1",
  pieces: [{ id: "piece" }],
  stock: [{ lotId: "lot" }],
  source: "MARKET",
  buyerName: "Nimal Perera",
  status: "IN_PROGRESS",
  product: "Carrots",
  unit: "kg",
  quantity: 100,
  unitPrice: 150,
  date: "2026-12-10",
  portionDueDate: null,
  assigned: 60,
  received: 20,
  unassigned: 40,
  revenue: 15000,
  cost: 9000,
  margin: 6000,
  costIncomplete: false,
  planRisk: null,
  pendingRequests: 1,
  deliveredAt: null,
  notes: "x".repeat(300),
  ...over,
});

const party = (firstName: string, lastName: string) => ({ firstName, lastName });
const req = (over: Record<string, unknown> = {}) => ({
  id: "r",
  status: "PENDING",
  product: "Tomatoes",
  unit: "kg",
  quantity: 10,
  unitPrice: 200,
  date: "2026-12-12",
  portionDueDate: null,
  rejectReason: null,
  notes: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  ...over,
});

describe("Selling listings for AI", () => {
  it("compacts orders, puts open ones first by delivery date and sums totals", () => {
    const res = orderListing([
      order({ status: "DELIVERED", date: "2026-12-01", revenue: 1000, margin: 100, pendingRequests: 0 }),
      order({ date: "2026-12-12", product: "Beans" }),
      order({ status: "READY", date: "2026-12-08", unassigned: 0 }),
      order({ status: "CANCELLED", revenue: 99999, margin: 99999, pendingRequests: 0 }),
    ]);
    assert.deepEqual(res.orders.map((o) => o.deliveryDate), ["2026-12-08", "2026-12-12", "2026-12-10", "2026-12-01"]);
    const first = res.orders[0];
    assert.equal(first.id, undefined);
    assert.equal(first.pieces, undefined);
    assert.equal(first.place, "market");
    assert.equal(first.notes.length, 200);
    assert.deepEqual(res.totals.byStatus, { DELIVERED: 1, IN_PROGRESS: 1, READY: 1, CANCELLED: 1 });
    assert.equal(res.totals.openRevenueLkr, 30000);
    assert.equal(res.totals.openStillToSource, 1);
    assert.equal(res.totals.revenueLkr, 31000, "cancelled orders don't count");
    assert.equal(res.totals.marginLkr, 12100);
    assert.equal(res.totals.requestsWaitingForYou, 2);
  });

  it("filters orders by status and product", () => {
    const orders = [order(), order({ product: "Beans" }), order({ status: "DELIVERED" })];
    assert.equal(orderListing(orders, "IN_PROGRESS").total, 2);
    assert.equal(orderListing(orders, undefined, "bean").total, 1);
    assert.equal(orderListing(orders, "DELIVERED", "bean").total, 0);
    assert.equal(orderListing(orders, undefined, undefined, 1).shown, 1);
  });

  it("lists my offers with open ones first, marking expired ones", () => {
    const base = {
      id: "o",
      requests: [{ id: "x" }],
      product: "Carrots",
      unit: "kg",
      quantity: 50,
      taken: 10,
      available: 40,
      unitPrice: 100,
      availableFrom: "2026-12-07",
      availableUntil: null,
      upcoming: false,
      expired: false,
      pendingRequests: 2,
      visibleTo: ["BUYER"],
      location: null,
      fromLot: { id: "lot", code: "LOT-1" },
      plan: null,
    };
    const res = myOfferListing([
      { ...base, status: "CLOSED", pendingRequests: 0 },
      { ...base, status: "OPEN", expired: true, pendingRequests: 0 },
      { ...base, status: "OPEN", fromLot: null, plan: { status: "GROWING", harvestFrom: "2027-01-10", harvestUntil: null, expectedQuantity: 100 } },
    ]);
    assert.equal(res.offers[0].status, "OPEN");
    assert.match(res.offers[0].from, /crop \(growing, harvest from 2027-01-10\)/);
    assert.equal(res.offers.find((o) => o.status === "EXPIRED")?.from, "stock lot LOT-1");
    assert.equal(res.offers[0].requests, undefined);
    assert.deepEqual(res.totals, { open: 1, openValueLkr: 4000, soldLkr: 3000, requestsWaitingForYou: 2 });
  });

  it("merges every kind of request, with ones waiting for my reply first", () => {
    const res = requestListing({
      supplySent: [req({ buyer: party("Nimal", "Perera"), status: "ACCEPTED", createdAt: "2026-12-05T00:00:00.000Z" })],
      supplyReceived: [req({ seller: party("Sunil", "Fernando"), overCommits: true })],
      offerSent: [req({ poster: party("Kamala", "Silva"), planRisk: "FAILED" })],
      offerReceived: [req({ requester: party("Ruwan", "Jayasuriya"), exceedsAvailable: false, createdAt: "2026-12-03T00:00:00.000Z" })],
      trades: [req({ direction: "SELL", trader: { id: "t", name: "Lanka Traders", phone: null }, unitPrice: null, status: "REJECTED", rejectReason: "Too late" })],
    });
    assert.equal(res.total, 5);
    assert.deepEqual(
      res.requests.map((r) => [r.side, r.place, r.direction, r.with, r.needsYourReply]),
      [
        ["selling", "market", "received", "Ruwan J.", true],
        ["buying", "market", "received", "Sunil F.", true],
        ["buying", "market", "sent", "Kamala S.", false],
        ["selling", "market", "sent", "Nimal P.", false],
        ["selling", "off_market", "sent", "Lanka Traders", false],
      ],
    );
    assert.equal(res.requests[1].warning, "accepting would cover more than you need");
    assert.equal(res.requests[2].warning, "crop failed");
    assert.equal(res.requests[4].rejectReason, "Too late");
    assert.equal(res.requests[0].createdAt, undefined);
    assert.equal(res.totals.needYourReply, 2);
    assert.equal(res.totals.waitingOnOthers, 1);
    assert.deepEqual(res.totals.bySide, { selling: 3, buying: 2 });
  });

  it("filters requests by side, place and status, keeping the totals for all", () => {
    const src = {
      supplySent: [req({ buyer: party("A", "B") })],
      supplyReceived: [],
      offerSent: [req({ poster: party("C", "D"), planRisk: null })],
      offerReceived: [],
      trades: [req({ direction: "BUY", trader: { id: "t", name: "T", phone: null }, status: "ACCEPTED" })],
    };
    assert.equal(requestListing(src, { side: "buying" }).total, 2);
    assert.equal(requestListing(src, { place: "off_market" }).total, 1);
    assert.equal(requestListing(src, { status: "PENDING", side: "selling" }).total, 1);
    assert.equal(requestListing(src, { status: "REJECTED" }).totals.byStatus.PENDING, 2);
  });

  it("lists produce plans, crops still to harvest first, with what's uncommitted", () => {
    const plan = (over: Record<string, unknown> = {}) => ({
      id: "p",
      lot: null,
      product: "Tomatoes",
      unit: "kg",
      expectedQuantity: 500,
      status: "GROWING",
      statusNote: null,
      plantingDate: "2026-10-01",
      harvestFrom: "2027-01-10",
      harvestUntil: null,
      harvestedQuantity: null,
      harvestedAt: null,
      committed: 200,
      risk: null,
      location: "Nuwara Eliya",
      offers: [{ id: "o", status: "OPEN", quantity: 300, unitPrice: 120, available: 100, taken: 200, pendingRequests: 1 }],
      ...over,
    });
    const res = planListing([
      plan({ status: "HARVESTED", harvestFrom: "2026-11-01", harvestedQuantity: 150, committed: 200, risk: "SHORTFALL" }),
      plan({ harvestFrom: "2027-02-01", offers: [] }),
      plan(),
    ]);
    assert.deepEqual(res.plans.map((p) => p.harvestFrom), ["2027-01-10", "2027-02-01", "2026-11-01"]);
    assert.equal(res.plans[0].uncommitted, 300);
    assert.equal(res.plans[2].uncommitted, 0);
    assert.equal(res.plans[0].onMarket[0].id, undefined);
    assert.deepEqual(res.totals, { byStatus: { HARVESTED: 1, GROWING: 2 }, atRisk: 1, notOnMarket: 1 });
  });
});
