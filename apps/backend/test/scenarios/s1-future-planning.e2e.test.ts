/**
 * S1 – Future produce planning. A farmer publishes harvest plans before planting; buyers and sellers discover them
 * on the market and commit to them before harvest, without the plan being sold more than once.
 */
import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import { as, day, uniq, type Session } from "../support/api.ts";

let farmer: Session, farmer2: Session, hotel: Session, wholesaler: Session;

before(async () => {
  [farmer, farmer2, hotel, wholesaler] = await Promise.all([as("supplier", 1), as("supplier", 2), as("buyer", 1), as("seller", 1)]);
});

/** A plan plus its (open) market offer. */
async function planOnMarket(name: string, expected: number, inDays: number, offerQty = expected, price = 120) {
  const plan = await farmer.post("/produce-plans", { product: name, unit: "kg", expectedQuantity: expected, harvestFrom: day(inDays) });
  const offer = await farmer.post("/offers", {
    product: name,
    unit: "kg",
    quantity: offerQty,
    unitPrice: price,
    availableFrom: day(inDays),
    producePlanId: plan.id,
  });
  await farmer.patch(`/offers/${offer.id}`, { status: "OPEN", visibleTo: ["BUYER", "SELLER", "SUPPLIER"] });
  return { plan, offer };
}

describe("S1 future produce planning", () => {
  it("S1.1 a farmer publishes 3 future harvests and buyers/sellers can discover them as upcoming", async () => {
    const t = await planOnMarket(uniq("Tomato"), 500, 30);
    const c = await planOnMarket(uniq("Carrot"), 300, 45);
    const k = await planOnMarket(uniq("Cabbage"), 200, 60);
    for (const viewer of [hotel, wholesaler]) {
      const market = await viewer.get("/offers");
      for (const { offer } of [t, c, k]) {
        const seen = market.find((o: any) => o.id === offer.id);
        assert.ok(seen, `${viewer.email} sees the planned offer`);
        // The market must tell a pre-harvest offer apart from stock on hand.
        assert.equal(seen.upcoming, true, "offer is flagged as upcoming (not yet harvested)");
        assert.ok(seen.plan && seen.plan.status === "PLANNED", "market shows the crop status");
      }
      const upcoming = await viewer.get("/offers?availability=upcoming");
      assert.ok(upcoming.some((o: any) => o.id === t.offer.id), "upcoming filter lists planned produce");
      const now = await viewer.get("/offers?availability=now");
      assert.ok(!now.some((o: any) => o.id === t.offer.id), "available-now filter excludes planned produce");
    }
  });

  it("S1.2 one plan cannot be sold more than its expected harvest through several offers", async () => {
    const name = uniq("Tomato");
    const { plan } = await planOnMarket(name, 500, 30, 400);
    const second = await farmer.raw("POST", "/offers", {
      product: name,
      unit: "kg",
      quantity: 400,
      unitPrice: 120,
      availableFrom: day(30),
      producePlanId: plan.id,
    });
    assert.equal(second.status, 400, `second offer of 400 kg on a 500 kg plan is refused (got ${second.status})`);
  });

  it("S1.3 a plan offer cannot be raised above the expected harvest", async () => {
    const { offer } = await planOnMarket(uniq("Carrot"), 300, 45, 300);
    const r = await farmer.raw("PATCH", `/offers/${offer.id}`, { quantity: 900 });
    assert.equal(r.status, 400, `raising a 300 kg plan's offer to 900 kg is refused (got ${r.status})`);
  });

  it("S1.4 the farmer cannot lower the expected harvest below what is already offered in total", async () => {
    const name = uniq("Beans");
    const { plan } = await planOnMarket(name, 500, 30, 250);
    // A second offer within the plan's capacity.
    const o2 = await farmer.post("/offers", { product: name, unit: "kg", quantity: 200, unitPrice: 100, availableFrom: day(30), producePlanId: plan.id });
    await farmer.patch(`/offers/${o2.id}`, { status: "OPEN", visibleTo: ["BUYER"] });
    const r = await farmer.raw("PATCH", `/produce-plans/${plan.id}`, { expectedQuantity: 300 });
    assert.equal(r.status, 400, `lowering to 300 kg while 450 kg is offered is refused (got ${r.status})`);
  });

  it("S1.5 a delayed harvest moves the market offer's availability date", async () => {
    const { plan, offer } = await planOnMarket(uniq("Cabbage"), 200, 60);
    await farmer.patch(`/produce-plans/${plan.id}`, { harvestFrom: day(75) });
    const mine = await farmer.get("/offers/mine");
    const o = mine.find((x: any) => x.id === offer.id);
    assert.equal(o.availableFrom, day(75), "offer availableFrom follows the delayed harvest");
  });

  it("S1.6 buyer and seller commit to future harvest; it is reserved without becoming stock", async () => {
    const name = uniq("Tomato");
    const { plan, offer } = await planOnMarket(name, 500, 30);
    // The wholesaler buys 200 kg of the future harvest for stock.
    const req = await wholesaler.post("/offer-requests", { offerId: offer.id, quantity: 200, date: day(30) });
    await farmer.post(`/offer-requests/${req.id}/accept`);
    const after = (await farmer.get("/offers/mine")).find((x: any) => x.id === offer.id);
    assert.equal(after.taken, 200);
    assert.equal(after.available, 300);
    // Nothing is in the farmer's stock until harvest.
    const lots = await farmer.get("/stock/lots");
    assert.ok(!lots.some((l: any) => l.product === name), "unharvested produce is not stock");
    void plan;
  });

  it("S1.7 a harvest smaller than what was sold needs explicit confirmation and flags the deals at risk", async () => {
    const name = uniq("Tomato");
    const { plan, offer } = await planOnMarket(name, 500, 30);
    const req = await wholesaler.post("/offer-requests", { offerId: offer.id, quantity: 400, date: day(30) });
    await farmer.post(`/offer-requests/${req.id}/accept`);
    const short = await farmer.raw("POST", `/produce-plans/${plan.id}/status`, { status: "HARVESTED", harvestedQuantity: 300 });
    assert.equal(short.status, 409, `harvesting 300 kg when 400 kg is sold needs confirmation (got ${short.status})`);
    await farmer.post(`/produce-plans/${plan.id}/status`, { status: "HARVESTED", harvestedQuantity: 300, confirmShortfall: true });
    const mine = await wholesaler.get("/offer-requests/mine");
    const r = mine.find((x: any) => x.id === req.id);
    assert.equal(r.planRisk, "SHORTFALL", "the buyer of the future harvest sees the shortfall");
  });

  it("S1.8 after harvest the plan's market offer stops selling, so produce isn't sold twice (offer + lot)", async () => {
    const name = uniq("Carrot");
    const { plan, offer } = await planOnMarket(name, 300, 30);
    await farmer.post(`/produce-plans/${plan.id}/status`, { status: "HARVESTED", harvestedQuantity: 300 });
    const o = (await farmer.get("/offers/mine")).find((x: any) => x.id === offer.id);
    assert.equal(o.status, "CLOSED", "plan offer closes when the crop becomes a stock lot");
    const r = await hotel.raw("POST", "/offer-requests", { offerId: offer.id, quantity: 10, date: day(30) });
    assert.ok(r.status >= 400, "closed pre-harvest offer can't be requested");
  });

  it("S1.9 a failed crop closes its offers, can't be reopened, and flags accepted deals at risk", async () => {
    const name = uniq("Cabbage");
    const { plan, offer } = await planOnMarket(name, 200, 60);
    const req = await wholesaler.post("/offer-requests", { offerId: offer.id, quantity: 50, date: day(60) });
    await farmer.post(`/offer-requests/${req.id}/accept`);
    await farmer.post(`/produce-plans/${plan.id}/status`, { status: "FAILED", note: "blight" });
    const reopen = await farmer.raw("PATCH", `/offers/${offer.id}`, { status: "OPEN", visibleTo: ["BUYER"] });
    assert.equal(reopen.status, 400, `offer of a failed crop can't be reopened (got ${reopen.status})`);
    const r = (await wholesaler.get("/offer-requests/mine")).find((x: any) => x.id === req.id);
    assert.equal(r.planRisk, "FAILED", "the buyer sees the crop failed");
  });

  it("S1.10 a plan offer can't be available before the harvest starts", async () => {
    const name = uniq("Leeks");
    const plan = await farmer.post("/produce-plans", { product: name, unit: "kg", expectedQuantity: 100, harvestFrom: day(40) });
    const r = await farmer.raw("POST", "/offers", { product: name, unit: "kg", quantity: 100, unitPrice: 90, availableFrom: day(1), producePlanId: plan.id });
    assert.equal(r.status, 400, `selling a 40-day crop from tomorrow is refused (got ${r.status})`);
  });

  it("S1.11 a supplier can buy another supplier's future harvest", async () => {
    const { offer } = await planOnMarket(uniq("Pumpkin"), 300, 20);
    const r = await farmer2.post("/offer-requests", { offerId: offer.id, quantity: 100, date: day(20) });
    const acc = await farmer.post(`/offer-requests/${r.id}/accept`);
    assert.equal(acc.status, "ACCEPTED");
  });
  it("S1.12 a farmer's order for a pre-sold crop shows the crop failed, so it can source elsewhere or cancel", async () => {
    const name = uniq("Brinjal");
    const { plan, offer } = await planOnMarket(name, 150, 25);
    const p = await hotel.post("/products", { name, unit: "kg" });
    const d = await hotel.post("/demands", { productId: p.id, period: "DAILY", date: day(26), quantity: 60, unit: "kg", fulfillment: "AT_ONCE" });
    const req = await hotel.post("/offer-requests", { offerId: offer.id, demandId: d.id, quantity: 60, date: day(26) });
    await farmer.post(`/offer-requests/${req.id}/accept`);
    let order = (await farmer.get("/orders")).find((o: any) => o.product === name);
    assert.equal(order.planRisk, null);
    await farmer.post(`/produce-plans/${plan.id}/status`, { status: "FAILED", note: "flood" });
    order = (await farmer.get("/orders")).find((o: any) => o.product === name);
    assert.equal(order.planRisk, "FAILED");
    const plans = await farmer.get("/produce-plans");
    const pl = plans.find((x: any) => x.id === plan.id);
    assert.equal(pl.committed, 60);
    assert.equal(pl.risk, "FAILED");
  });

  it("S1.13 produce insights sum a farmer's plans per product and show the harvest outlook (suppliers only)", async () => {
    const name = uniq("Insight Okra");
    await farmer.post("/produce-plans", { product: name, unit: "kg", expectedQuantity: 200, harvestFrom: day(10) });
    await planOnMarket(name, 300, 20, 120);
    const r = await farmer.get("/produce-plans/insights");
    const p = r.products.find((x: any) => x.product === name);
    assert.ok(p, "the new product is listed");
    assert.equal(p.plans, 2);
    assert.equal(p.growing, 2);
    assert.equal(p.expected, 500);
    assert.equal(p.committed, 0);
    assert.equal(p.uncommitted, 500);
    assert.equal(p.onMarket, 120);
    assert.equal(p.nextHarvest, day(10));
    assert.equal(r.outlook.length, 8);
    const weekly = r.outlook.flatMap((w: any) => w.items.filter((i: any) => i.product === name).map((i: any) => i.expected));
    assert.deepEqual(weekly, [200, 300]);
    for (const key of ["PLANNED", "PLANTED", "GROWING", "HARVESTED", "FAILED"]) assert.equal(typeof r.statuses[key], "number", key);
    assert.equal((await wholesaler.raw("GET", "/produce-plans/insights")).status, 403);
    assert.equal((await hotel.raw("GET", "/produce-plans/insights")).status, 403);
  });
});
