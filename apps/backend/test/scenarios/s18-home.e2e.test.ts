/**
 * S18 – Home summary: one call with what needs the user now. Uses freshly registered accounts, so the counts are exact
 * and demo users are never modified.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { day, product, Session, uniq } from "../support/api.ts";

const PW = "HomeView@12345";
const SECTIONS = ["alerts", "ordersAtRisk", "dealsAtRisk", "requestsToAnswer", "ordersDue", "harvests", "lotsToCheck", "needs"];

async function register(prefix: string, accountType: "BUYER" | "SELLER" | "SUPPLIER"): Promise<Session> {
  const email = `home-${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}@test.com`;
  const s = new Session(email);
  await s.post("/auth/register", { firstName: "Home", lastName: prefix, email, password: PW, confirmPassword: PW, accountType });
  return s;
}

/** A crop on the market before harvest, with `buyer`'s accepted request for 40 kg of it. */
async function presold(farmer: Session, buyer: Session, name: string) {
  const plan = await farmer.post("/produce-plans", { product: name, unit: "kg", expectedQuantity: 100, harvestFrom: day(30) });
  const offer = await farmer.post("/offers", { product: name, unit: "kg", quantity: 100, unitPrice: 90, availableFrom: day(30), producePlanId: plan.id });
  await farmer.patch(`/offers/${offer.id}`, { status: "OPEN", visibleTo: ["BUYER", "SELLER"] });
  const p = await product(buyer, name);
  const demand = await buyer.post("/demands", { productId: p.id, period: "DAILY", date: day(31), quantity: 40, unit: "kg", fulfillment: "AT_ONCE" });
  const request = await buyer.post("/offer-requests", { offerId: offer.id, demandId: demand.id, quantity: 40, date: day(31) });
  return { plan, offer, request, demand };
}

describe("S18 home summary", () => {
  it("S18.1 needs a sign-in, and is quiet for a new buyer", async () => {
    assert.equal((await new Session("nobody@test.com").raw("GET", "/home")).status, 401);
    const home = await (await register("new", "BUYER")).get("/home");
    assert.deepEqual(Object.keys(home).sort(), [...SECTIONS].sort());
    for (const s of SECTIONS) assert.deepEqual(home[s], { items: [], total: 0 }, s);
  });

  it("S18.2 a request to answer becomes an order to deliver, then one at risk when the crop fails", async () => {
    const [farmer, hotel] = await Promise.all([register("f2", "SUPPLIER"), register("b2", "BUYER")]);
    const { plan, request } = await presold(farmer, hotel, uniq("Okra"));

    let home = await farmer.get("/home");
    assert.equal(home.requestsToAnswer.total, 1);
    assert.equal(home.requestsToAnswer.items[0].offerRequest.id, request.id);
    assert.equal(home.requestsToAnswer.items[0].supplyRequest, undefined);

    await farmer.post(`/offer-requests/${request.id}/accept`);
    home = await farmer.get("/home");
    assert.deepEqual([home.requestsToAnswer.total, home.ordersDue.total, home.ordersAtRisk.total], [0, 1, 0]);

    await farmer.post(`/produce-plans/${plan.id}/status`, { status: "FAILED", note: "flood" });
    home = await farmer.get("/home");
    assert.deepEqual([home.ordersDue.total, home.ordersAtRisk.total], [0, 1]);
    const theirs = await hotel.get("/home");
    assert.deepEqual(theirs.dealsAtRisk.items.map((r: any) => [r.id, r.planRisk]), [[request.id, "FAILED"]]);
  });

  it("S18.3 a purchase at risk leaves Home once the farmer delivers it from elsewhere", async () => {
    const [farmer, hotel] = await Promise.all([register("f3", "SUPPLIER"), register("b3", "BUYER")]);
    const { plan, request } = await presold(farmer, hotel, uniq("Leeks"));
    await farmer.post(`/offer-requests/${request.id}/accept`);
    await farmer.post(`/produce-plans/${plan.id}/status`, { status: "FAILED", note: "blight" });
    assert.equal((await hotel.get("/home")).dealsAtRisk.total, 1);

    const order = (await farmer.get("/home")).ordersAtRisk.items[0];
    await farmer.post(`/orders/${order.id}/pieces`, { supplierName: "Neighbour", quantity: 40, unitPrice: 80, date: day(0) });
    await farmer.patch(`/orders/${order.id}`, { status: "DELIVERED" });

    const home = await hotel.get("/home");
    assert.equal(home.dealsAtRisk.total, 0, "nothing left to do about it");
    assert.equal(home.lotsToCheck.total, 1, "the delivery is waiting for inspection");
    assert.equal((await farmer.get("/home")).ordersAtRisk.total, 0);
    const listed = (await hotel.get("/offer-requests/mine")).find((r: any) => r.id === request.id);
    assert.equal(listed.planRisk, "FAILED", "the full list is unchanged");
  });

  it("S18.4 a supplier sees harvests due within 14 days or overdue, the first 3 and the total", async () => {
    const farmer = await register("f4", "SUPPLIER");
    const crop = (harvestFrom: string) => farmer.post("/produce-plans", { product: uniq("Beans"), unit: "kg", expectedQuantity: 10, harvestFrom });
    for (const n of [12, -3, 20, 5, 2]) await crop(day(n));
    const { harvests } = await farmer.get("/home");
    assert.equal(harvests.total, 4);
    assert.deepEqual(harvests.items.map((h: any) => [h.plan.harvestFrom, h.overdue]), [[day(-3), true], [day(2), false], [day(5), false]]);
  });

  it("S18.5 needs are what others are short of, never your own posts, and not for buyers", async () => {
    const [hotel, seller, other] = await Promise.all([register("b5", "BUYER"), register("s5", "SELLER"), register("o5", "BUYER")]);
    const name = uniq("Pumpkin");
    const p = await product(hotel, name);
    const d = await hotel.post("/demands", { productId: p.id, period: "DAILY", date: day(1), quantity: 60, unit: "kg", fulfillment: "AT_ONCE" });
    const before = (await seller.get("/home")).needs.total;
    await hotel.post("/feed", { demandId: d.id, visibleTo: ["BUYER", "SELLER", "SUPPLIER"] });
    const { needs } = await seller.get("/home");
    assert.equal(needs.total, before + 1);
    assert.ok(needs.items.length <= 3);
    assert.ok(needs.items.every((n: any) => n.status === "SHORT"));
    assert.deepEqual((await other.get("/home")).needs, { items: [], total: 0 });

    // The seller asks the market for stock themselves: not something for them to supply.
    const own = await product(seller, uniq("Own need"));
    const mine = await seller.post("/demands", { productId: own.id, period: "DAILY", date: day(1), quantity: 5, unit: "kg", fulfillment: "AT_ONCE" });
    await seller.post("/feed", { demandId: mine.id, visibleTo: ["SUPPLIER", "SELLER"] });
    assert.equal((await seller.get("/home")).needs.total, before + 1);
  });

  it("S18.6 still answers quickly with a saved location, whatever the forecasts do", async () => {
    const s = await register("w6", "SELLER");
    await s.post("/locations", {
      name: "Shop", address: "12 Temple Rd, Dambulla", addressLine1: "12 Temple Rd", city: "Dambulla", district: "Matale", province: "Central",
      latitude: 7.87, longitude: 80.65,
    });
    const started = Date.now();
    const home = await s.get("/home");
    assert.ok(Date.now() - started < 6000);
    assert.ok(home.alerts.items.every((a: any) => a.place === "Shop"));
  });
});
