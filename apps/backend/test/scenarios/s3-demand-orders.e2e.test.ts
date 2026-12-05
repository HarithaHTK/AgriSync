/**
 * S3 – Demand and order management edge cases: several sellers on one demand, partial fulfilment, demand changes after
 * commitment, cancellations, delivery without stock, and who may respond to a demand.
 */
import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import { as, day, uniq, product, type Session } from "../support/api.ts";

let hotel: Session, restaurant: Session, s1: Session, s2: Session, s3: Session;

before(async () => {
  [hotel, restaurant, s1, s2, s3] = await Promise.all([as("buyer", 1), as("buyer", 3), as("seller", 1), as("seller", 2), as("seller", 3)]);
});

/** A published daily demand of `qty` kg, visible to `visibleTo`. */
async function publishedDemand(qty: number, visibleTo = ["SELLER", "SUPPLIER"], name = uniq("Onion")) {
  const p = await product(hotel, name);
  const demand = await hotel.post("/demands", { productId: p.id, period: "DAILY", date: day(4), quantity: qty, unit: "kg", fulfillment: "AT_ONCE" });
  const post = await hotel.post("/feed", { demandId: demand.id, visibleTo });
  return { demand, post, name };
}

const offer = (s: Session, postId: string, quantity: number, unitPrice = 200) =>
  s.post("/supply-requests", { postId, quantity, unitPrice, date: day(4) });

const myPost = async (id: string) => (await hotel.get("/feed/mine")).find((p: any) => p.id === id);

describe("S3 demand & order management", () => {
  it("S3.1 several sellers respond to one demand; partial acceptance leaves the rest open to others", async () => {
    const { post } = await publishedDemand(200);
    const a = await offer(s1, post.id, 120);
    const b = await offer(s2, post.id, 120);
    assert.equal(a.status, "PENDING");
    assert.equal(b.status, "PENDING");
    await hotel.post(`/supply-requests/${a.id}/accept`);
    assert.equal((await myPost(post.id)).remaining, 80, "post shows 80 kg still needed after accepting 120 kg");
    // A third seller can't now offer more than is still needed.
    const c = await s3.raw("POST", "/supply-requests", { postId: post.id, quantity: 150, unitPrice: 190, date: day(4) });
    assert.equal(c.status, 400, `offering 150 kg when 80 kg is needed is refused (got ${c.status})`);
    // Accepting seller 2's 120 kg would overcommit: it needs an explicit force.
    const over = await hotel.raw("POST", `/supply-requests/${b.id}/accept`, {});
    assert.equal(over.status, 409);
  });

  it("S3.2 a buyer can view but not supply another buyer's demand", async () => {
    const { post } = await publishedDemand(50, ["BUYER", "SELLER"]);
    const r = await restaurant.raw("POST", "/supply-requests", { postId: post.id, quantity: 10, unitPrice: 100, date: day(4) });
    assert.equal(r.status, 400, `buyer offering to supply a demand is refused (got ${r.status})`);
  });

  it("S3.3 a demand can't be cut below what sellers are already committed to", async () => {
    const { demand, post } = await publishedDemand(200);
    const a = await offer(s1, post.id, 150);
    await hotel.post(`/supply-requests/${a.id}/accept`);
    const r = await hotel.raw("PATCH", `/demands/${demand.id}`, { quantity: 100 });
    assert.equal(r.status, 400, `reducing 200→100 kg with 150 kg committed is refused (got ${r.status})`);
    // Raising it is fine and reopens room for others.
    await hotel.patch(`/demands/${demand.id}`, { quantity: 260 });
    assert.equal((await myPost(post.id)).remaining, 110);
  });

  it("S3.4 a seller cancelling an accepted order cancels the buyer's supply and reopens the demand", async () => {
    const { post } = await publishedDemand(100);
    const a = await offer(s1, post.id, 100);
    await hotel.post(`/supply-requests/${a.id}/accept`);
    assert.equal((await myPost(post.id)).remaining, 0);
    const order = (await s1.get("/orders")).find((o: any) => o.requestId === a.id);
    await s1.patch(`/orders/${order.id}`, { status: "CANCELLED" });
    const supplies = await hotel.get(`/supplies`);
    const sup = supplies.find((x: any) => x.id === (order.buyerSupplyId ?? a.supplyId) || (x.supplierName && x.quantity === 100 && x.demandId === post.demandId));
    assert.equal(sup?.status, "CANCELLED", "buyer's supply is cancelled");
    const p = await myPost(post.id);
    assert.equal(p.status, "OPEN", "demand post reopens");
    assert.equal(p.remaining, 100, "the full quantity is needed again");
    // Another seller can now pick it up.
    const b = await offer(s2, post.id, 100);
    assert.equal(b.status, "PENDING");
  });

  it("S3.5 an order can't be marked delivered when nothing was sourced for it", async () => {
    const { post } = await publishedDemand(70);
    const a = await offer(s1, post.id, 70);
    await hotel.post(`/supply-requests/${a.id}/accept`);
    const order = (await s1.get("/orders")).find((o: any) => o.requestId === a.id);
    const r = await s1.raw("PATCH", `/orders/${order.id}`, { status: "DELIVERED" });
    assert.equal(r.status, 400, `delivering an order with 0 of 70 kg sourced is refused (got ${r.status})`);
  });

  it("S3.6 a buyer can't delete a demand while a seller is working on an order for it", async () => {
    const { demand, post } = await publishedDemand(40);
    const a = await offer(s1, post.id, 40);
    await hotel.post(`/supply-requests/${a.id}/accept`);
    const r = await hotel.raw("DELETE", `/demands/${demand.id}`);
    assert.equal(r.status, 400, `deleting a demand with a live seller order is refused (got ${r.status})`);
  });

  it("S3.7 a request can't be accepted after the seller withdrew it", async () => {
    const { post } = await publishedDemand(30);
    const a = await offer(s1, post.id, 30);
    await s1.post(`/supply-requests/${a.id}/withdraw`);
    const r = await hotel.raw("POST", `/supply-requests/${a.id}/accept`, {});
    assert.equal(r.status, 400);
  });
});
