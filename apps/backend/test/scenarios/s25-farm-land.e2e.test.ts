/**
 * S25 – Land for crops. A farmer with empty land but no crop in mind lists the land with what it suits; buyers and
 * sellers request a crop on it; accepting plans the crop on the land with a pre-harvest deal, and from then on it
 * follows the pre-harvest flow (D19).
 */
import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import { as, day, uniq, type Session } from "../support/api.ts";

let farmer: Session, hotel: Session, wholesaler: Session;

before(async () => {
  [farmer, hotel, wholesaler] = await Promise.all([as("supplier", 1), as("buyer", 1), as("seller", 1)]);
});

/** Land listed and put on the market for everyone. */
async function landOnMarket(availableFrom = day(5)) {
  const land = await farmer.post("/farm-lands", {
    name: uniq("Lake field"),
    location: "Nuwara Eliya",
    area: 2,
    areaUnit: "acre",
    soilType: "Loamy",
    waterSource: "Well",
    suitableCrops: ["Carrots", "Beans", "Leeks"],
    availableFrom,
  });
  assert.equal(land.status, "DRAFT", "land is saved as a draft first");
  return farmer.patch(`/farm-lands/${land.id}`, { status: "OPEN", visibleTo: ["BUYER", "SELLER", "SUPPLIER"] });
}

async function hotelDemand(name: string, quantity: number, inDays: number) {
  const p = await hotel.post("/products", { name, unit: "kg" });
  return hotel.post("/demands", { productId: p.id, period: "DAILY", date: day(inDays), quantity, unit: "kg", fulfillment: "AT_ONCE" });
}

describe("S25 land for crops", () => {
  it("S25.1 listed land is on the market for others, not in the draft or for its farmer", async () => {
    const land = await landOnMarket();
    assert.equal(land.status, "OPEN");
    for (const viewer of [hotel, wholesaler]) {
      const seen = (await viewer.get("/farm-lands")).find((l: any) => l.id === land.id);
      assert.ok(seen, `${viewer.email} sees the land`);
      assert.deepEqual(seen.suitableCrops, ["Carrots", "Beans", "Leeks"]);
    }
    assert.ok(!(await farmer.get("/farm-lands")).some((l: any) => l.id === land.id), "the farmer doesn't see their own land on the market");
  });

  it("S25.2 accepting a buyer's request plans the crop on the land with an accepted pre-harvest deal", async () => {
    const land = await landOnMarket();
    const name = uniq("Carrot");
    const demand = await hotelDemand(name, 300, 70);
    const req = await hotel.post("/land-requests", {
      landId: land.id, product: name, unit: "kg", quantity: 300, unitPrice: 150, neededBy: day(70), demandId: demand.id,
    });
    assert.equal(req.status, "PENDING");
    assert.equal(req.purpose, "DEMAND");
    const received = await farmer.get("/land-requests");
    assert.ok(received.some((r: any) => r.id === req.id), "the farmer sees the request");

    const acc = await farmer.post(`/land-requests/${req.id}/accept`, { expectedQuantity: 400, plantingDate: day(10), harvestFrom: day(65) });
    assert.equal(acc.status, "ACCEPTED");
    assert.ok(acc.producePlanId && acc.offerRequestId);
    assert.equal(acc.planStatus, "PLANNED");

    const plan = (await farmer.get("/produce-plans")).find((p: any) => p.id === acc.producePlanId);
    assert.equal(plan.farmLandId, land.id, "the plan is on the land");
    assert.equal(plan.expectedQuantity, 400);
    assert.equal(plan.committed, 300, "the requested quantity is committed on the plan");

    const deal = (await hotel.get("/offer-requests/mine")).find((r: any) => r.id === acc.offerRequestId);
    assert.equal(deal.status, "ACCEPTED", "the buyer has an accepted pre-harvest deal");
    const order = (await farmer.get("/orders")).find((o: any) => o.product === name);
    assert.ok(order, "the farmer has an order to fill from the harvest");

    const mine = (await farmer.get("/farm-lands/mine")).find((l: any) => l.id === land.id);
    assert.equal(mine.status, "OPEN", "the land stays on the market");
    assert.ok(mine.plans.some((p: any) => p.id === plan.id));
  });

  it("S25.3 the land takes more than one request, and a seller can request for their own stock", async () => {
    const land = await landOnMarket();
    const beans = uniq("Beans");
    const leeks = uniq("Leeks");
    const r1 = await wholesaler.post("/land-requests", { landId: land.id, product: beans, unit: "kg", quantity: 100, unitPrice: 90, neededBy: day(60) });
    assert.equal(r1.purpose, "STOCK");
    const r2 = await wholesaler.post("/land-requests", { landId: land.id, product: leeks, unit: "kg", quantity: 80, unitPrice: 110, neededBy: day(60) });
    await farmer.post(`/land-requests/${r1.id}/accept`, { harvestFrom: day(55) });
    const acc2 = await farmer.post(`/land-requests/${r2.id}/accept`, { harvestFrom: day(58) });
    assert.equal(acc2.status, "ACCEPTED");
    const mine = (await farmer.get("/farm-lands/mine")).find((l: any) => l.id === land.id);
    assert.equal(mine.plans.length, 2);
  });

  it("S25.4 requests that don't fit are refused", async () => {
    const land = await landOnMarket(day(20));
    const name = uniq("Leeks");
    const base = { landId: land.id, product: name, unit: "kg", quantity: 50, unitPrice: 100, neededBy: day(60) };
    assert.equal((await farmer.raw("POST", "/land-requests", base)).status, 400, "own land");
    assert.equal((await wholesaler.raw("POST", "/land-requests", { ...base, neededBy: day(10) })).status, 400, "needed before the land is free");
    assert.equal((await hotel.raw("POST", "/land-requests", base)).status, 400, "a buyer needs a demand");
    await wholesaler.post("/land-requests", base);
    assert.equal((await wholesaler.raw("POST", "/land-requests", base)).status, 409, "duplicate pending request");
    const r = await wholesaler.raw("POST", "/land-requests", { ...base, product: uniq("Beans") });
    assert.equal(r.status, 201);
    const early = await farmer.raw("POST", `/land-requests/${r.body.id}/accept`, { harvestFrom: day(15) });
    assert.equal(early.status, 400, "the crop can't start before the land is free");
    const less = await farmer.raw("POST", `/land-requests/${r.body.id}/accept`, { harvestFrom: day(50), expectedQuantity: 10 });
    assert.equal(less.status, 400, "expect at least what was asked for");
  });

  it("S25.5 closing the land cancels pending requests; closed land takes none", async () => {
    const land = await landOnMarket();
    const r = await wholesaler.post("/land-requests", { landId: land.id, product: uniq("Beans"), unit: "kg", quantity: 40, unitPrice: 90, neededBy: day(60) });
    await farmer.patch(`/farm-lands/${land.id}`, { status: "CLOSED" });
    const mine = (await wholesaler.get("/land-requests/mine")).find((x: any) => x.id === r.id);
    assert.equal(mine.status, "CANCELLED");
    const again = await wholesaler.raw("POST", "/land-requests", { landId: land.id, product: uniq("Beans"), unit: "kg", quantity: 40, unitPrice: 90, neededBy: day(60) });
    assert.equal(again.status, 400);
    assert.equal((await farmer.raw("DELETE", `/farm-lands/${land.id}`)).status, 400, "requested land can't be deleted");
  });

  it("S25.6 reject and withdraw", async () => {
    const land = await landOnMarket();
    const r1 = await wholesaler.post("/land-requests", { landId: land.id, product: uniq("Beans"), unit: "kg", quantity: 40, unitPrice: 90, neededBy: day(60) });
    const r2 = await wholesaler.post("/land-requests", { landId: land.id, product: uniq("Leeks"), unit: "kg", quantity: 40, unitPrice: 90, neededBy: day(60) });
    const rej = await farmer.post(`/land-requests/${r1.id}/reject`, { reason: "Not this season" });
    assert.equal(rej.status, "REJECTED");
    assert.equal(rej.rejectReason, "Not this season");
    const wd = await wholesaler.post(`/land-requests/${r2.id}/withdraw`);
    assert.equal(wd.status, "WITHDRAWN");
    assert.equal((await farmer.raw("POST", `/land-requests/${r2.id}/accept`, { harvestFrom: day(50) })).status, 400);
  });

  it("S25.7 a crop on requested land harvested short flags the deal at risk", async () => {
    const land = await landOnMarket();
    const name = uniq("Carrot");
    const r = await wholesaler.post("/land-requests", { landId: land.id, product: name, unit: "kg", quantity: 200, unitPrice: 120, neededBy: day(40) });
    const acc = await farmer.post(`/land-requests/${r.id}/accept`, { harvestFrom: day(30) });
    await farmer.post(`/produce-plans/${acc.producePlanId}/status`, { status: "HARVESTED", harvestedQuantity: 150, confirmShortfall: true });
    const mine = (await wholesaler.get("/land-requests/mine")).find((x: any) => x.id === r.id);
    assert.equal(mine.planRisk, "SHORTFALL");
    const deal = (await wholesaler.get("/offer-requests/mine")).find((x: any) => x.id === acc.offerRequestId);
    assert.equal(deal.planRisk, "SHORTFALL");
  });

  it("S25.8 the land can be deleted while no one has requested it", async () => {
    const land = await farmer.post("/farm-lands", { name: uniq("Spare plot"), location: "Badulla", area: 30, areaUnit: "perch", suitableCrops: [], availableFrom: day(1) });
    const r = await farmer.raw("DELETE", `/farm-lands/${land.id}`);
    assert.equal(r.status, 204);
  });
});
