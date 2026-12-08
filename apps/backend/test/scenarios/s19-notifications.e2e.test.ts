/**
 * S19 – Notifications: who is told about whose actions, reminders written once, and categories switched off. Registers
 * its own accounts, so their inboxes start empty.
 */
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { day, PASSWORD, product, Session, uniq } from "../support/api.ts";

let hotel: Session, wholesaler: Session, farmer: Session;

async function register(accountType: "BUYER" | "SELLER" | "SUPPLIER"): Promise<Session> {
  const s = new Session(`${uniq(accountType).replace(" ", ".").toLowerCase()}@example.com`);
  const body = { firstName: "Test", lastName: accountType, email: s.email, password: PASSWORD, confirmPassword: PASSWORD, accountType };
  await s.post("/auth/register", body);
  return s.login();
}

before(async () => {
  [hotel, wholesaler, farmer] = await Promise.all([register("BUYER"), register("SELLER"), register("SUPPLIER")]);
});

const inbox = async (s: Session): Promise<any[]> => (await s.get("/notifications")).items;
const unread = async (s: Session): Promise<number> => (await s.get("/notifications/unread-count")).unread;
const latest = async (s: Session) => (await inbox(s))[0];

async function publishedDemand(qty = 100, inDays = 10) {
  const name = uniq("Onion");
  const p = await product(hotel, name);
  const demand = await hotel.post("/demands", { productId: p.id, period: "DAILY", date: day(inDays), quantity: qty, unit: "kg", fulfillment: "AT_ONCE" });
  const post = await hotel.post("/feed", { demandId: demand.id, visibleTo: ["SELLER", "SUPPLIER"] });
  return { demand, post, name };
}

const supply = (postId: string, quantity = 40, inDays = 10) =>
  wholesaler.post("/supply-requests", { postId, quantity, unitPrice: 200, date: day(inDays) });

describe("S19 notifications", () => {
  it("S19.1 a request and its answer tell the other side, and nobody about their own action", async () => {
    const { post, name, demand } = await publishedDemand();
    const request = await supply(post.id);

    const asked = await latest(hotel);
    assert.equal(asked.type, "SUPPLY_REQUEST_RECEIVED");
    assert.deepEqual([asked.target, asked.targetId, asked.product, asked.quantity, asked.read], ["REQUEST_RECEIVED", request.id, name, 40, false]);
    assert.equal(asked.actorName, "Test SELLER");
    assert.equal(await unread(wholesaler), 0, "the sender is not told about its own request");

    await hotel.post(`/supply-requests/${request.id}/accept`);
    const answer = await latest(wholesaler);
    assert.deepEqual([answer.type, answer.target, answer.targetId], ["REQUEST_ACCEPTED", "MY_REQUEST", request.id]);

    // The buyer cancels the supply: the seller's order is told.
    const made = (await hotel.get("/supplies")).find((x: any) => x.demandId === demand.id);
    await hotel.patch(`/supplies/${made.id}/status`, { status: "CANCELLED" });
    const cancelled = await latest(wholesaler);
    assert.deepEqual([cancelled.type, cancelled.target], ["SUPPLY_CANCELLED", "ORDER"]);
  });

  it("S19.2 a rejection carries the reason; mark one and all as read", async () => {
    const { post } = await publishedDemand();
    const request = await supply(post.id);
    await hotel.post(`/supply-requests/${request.id}/reject`, { reason: "Too expensive" });
    const answer = await latest(wholesaler);
    assert.deepEqual([answer.type, answer.note], ["REQUEST_REJECTED", "Too expensive"]);

    const count = await unread(wholesaler);
    assert.equal((await wholesaler.post(`/notifications/${answer.id}/read`)).read, true);
    assert.equal(await unread(wholesaler), count - 1);
    assert.equal((await hotel.raw("POST", `/notifications/${answer.id}/read`)).status, 404, "not someone else's");
    await wholesaler.post("/notifications/read-all");
    assert.equal(await unread(wholesaler), 0);
  });

  it("S19.3 a category switched off writes nothing, and stays off for later pages", async () => {
    const off = await hotel.patch("/notifications/settings", { category: "NEW_REQUEST", enabled: false });
    assert.equal(off.categories.find((c: any) => c.category === "NEW_REQUEST").enabled, false);
    const before = (await inbox(hotel)).length;
    const { post } = await publishedDemand();
    await supply(post.id);
    assert.equal((await inbox(hotel)).length, before);

    const on = await hotel.patch("/notifications/settings", { category: "NEW_REQUEST", enabled: true });
    assert.ok(on.categories.every((c: any) => c.enabled));
    assert.equal((await inbox(hotel)).length, before, "switching it on does not bring back what was missed");
  });

  it("S19.4 taking a post down closes waiting requests", async () => {
    const { post } = await publishedDemand();
    const request = await supply(post.id);
    await hotel.del(`/feed/${post.id}`);
    const closed = await latest(wholesaler);
    assert.deepEqual([closed.type, closed.targetId], ["REQUEST_CLOSED", request.id]);
  });

  it("S19.5 delivering an order tells the buyer, and a due supply is reminded of once", async () => {
    const { post, demand } = await publishedDemand(30, 1);
    const request = await supply(post.id, 30, 1);
    await hotel.post(`/supply-requests/${request.id}/accept`);

    const reminded = (await inbox(hotel)).filter((n) => n.type === "DELIVERY_DUE");
    assert.equal(reminded.length, 1);
    assert.equal((await inbox(hotel)).filter((n) => n.type === "DELIVERY_DUE").length, 1, "once, however often it is read");
    assert.equal((await inbox(wholesaler)).filter((n) => n.type === "ORDER_DUE").length, 1);

    // Off-market stock isn't needed: the seller sources the whole order from a named supplier, then delivers.
    const order = (await wholesaler.get("/orders")).find((o: any) => o.date === day(1) && o.status === "IN_PROGRESS");
    await wholesaler.post(`/orders/${order.id}/pieces`, { supplierName: "A farm", quantity: 30, date: day(0) });
    await wholesaler.patch(`/orders/${order.id}`, { status: "DELIVERED" });
    const delivered = (await inbox(hotel)).find((n) => n.type === "DELIVERED");
    assert.deepEqual([delivered.target, delivered.targetId], ["DEMAND", demand.id]);
  });

  it("S19.6 a failed crop tells everyone who asked for it, once", async () => {
    const name = uniq("Tomato");
    const plan = await farmer.post("/produce-plans", { product: name, unit: "kg", expectedQuantity: 100, harvestFrom: day(2) });
    const offer = await farmer.post("/offers", { product: name, unit: "kg", quantity: 100, unitPrice: 90, availableFrom: day(2), producePlanId: plan.id });
    await farmer.patch(`/offers/${offer.id}`, { status: "OPEN", visibleTo: ["SELLER"] });
    const request = await wholesaler.post("/offer-requests", { offerId: offer.id, quantity: 10, date: day(3) });
    assert.ok((await inbox(farmer)).some((n) => n.type === "OFFER_REQUEST_RECEIVED" && n.targetId === request.id));
    assert.equal((await inbox(farmer)).filter((n) => n.type === "HARVEST_DUE").length, 1);

    await farmer.post(`/produce-plans/${plan.id}/status`, { status: "FAILED", note: "Flooded" });
    const about = (await inbox(wholesaler)).filter((n) => n.targetId === request.id);
    assert.deepEqual(about.map((n) => [n.type, n.note]), [["CROP_FAILED", "Flooded"]]);
  });

  /** The wholesaler's order for the hotel, with a part the farmer supplies. */
  async function orderWithPart(inDays = 10) {
    const { post, demand } = await publishedDemand(50, inDays);
    const request = await supply(post.id, 50, inDays);
    const accepted = await hotel.post(`/supply-requests/${request.id}/accept`);
    const order = await wholesaler.get(`/orders/${accepted.orderId}`);
    const market = await wholesaler.post("/feed/orders", { orderId: order.id, visibleTo: ["SUPPLIER"] });
    const part = await farmer.post("/supply-requests", { postId: market.id, quantity: 20, unitPrice: 150, date: day(inDays) });
    const taken = await wholesaler.post(`/supply-requests/${part.id}/accept`);
    return { demand, order, pieceId: taken.pieceId as string, theirOrderId: (await farmer.get(`/supply-requests/mine`)).find((r: any) => r.id === part.id).orderId };
  }

  const about = async (s: Session, targetId: string) =>
    (await inbox(s)).filter((n) => n.targetId === targetId && n.category !== "REMINDER").map((n) => n.type);

  it("S19.7 a supplier's part: delivered tells the seller, received tells the supplier", async () => {
    const { order, pieceId, theirOrderId } = await orderWithPart();
    await farmer.post(`/orders/${theirOrderId}/pieces`, { supplierName: "Own field", quantity: 20, date: day(0) });
    await farmer.patch(`/orders/${theirOrderId}`, { status: "DELIVERED" });
    assert.deepEqual(await about(wholesaler, order.id), ["DELIVERED"]);
    await wholesaler.post("/stock/seller/receive", { kind: "PIECE", id: pieceId, mode: "DIRECT" });
    assert.deepEqual(await about(farmer, theirOrderId), ["RECEIVED"]);
  });

  it("S19.8 cancelling tells whoever was counting on it, from either side", async () => {
    const a = await orderWithPart();
    await wholesaler.patch(`/orders/${a.order.id}`, { status: "CANCELLED" });
    assert.deepEqual(await about(farmer, a.theirOrderId), ["PART_CANCELLED"]);
    assert.deepEqual(await about(hotel, a.demand.id), ["ORDER_CANCELLED"]);

    const b = await orderWithPart();
    await farmer.patch(`/orders/${b.theirOrderId}`, { status: "CANCELLED" });
    assert.deepEqual(await about(wholesaler, b.order.id), ["PART_CANCELLED"]);

    const c = await orderWithPart();
    await wholesaler.del(`/orders/${c.order.id}/pieces/${c.pieceId}`);
    assert.deepEqual(await about(farmer, c.theirOrderId), ["PART_CANCELLED"]);
  });

  it("S19.9 a short harvest tells those whose purchase is still open", async () => {
    const name = uniq("Carrot");
    const plan = await farmer.post("/produce-plans", { product: name, unit: "kg", expectedQuantity: 100, harvestFrom: day(20) });
    const offer = await farmer.post("/offers", { product: name, unit: "kg", quantity: 100, unitPrice: 90, availableFrom: day(20), producePlanId: plan.id });
    await farmer.patch(`/offers/${offer.id}`, { status: "OPEN", visibleTo: ["SELLER"] });
    const request = await wholesaler.post("/offer-requests", { offerId: offer.id, quantity: 60, date: day(21) });
    await farmer.post(`/offer-requests/${request.id}/accept`);
    await farmer.post(`/produce-plans/${plan.id}/status`, { status: "HARVESTED", harvestedQuantity: 30, confirmShortfall: true });
    assert.deepEqual(await about(wholesaler, request.id), ["CROP_SHORT", "REQUEST_ACCEPTED"]);
  });
});
