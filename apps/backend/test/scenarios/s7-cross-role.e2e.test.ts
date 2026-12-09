/**
 * S7 – Cross-role trading and traceability: seller ↔ seller, buyer ← supplier directly, and a supplier filling part of a
 * seller's order from its own stock, with lot codes carried down the chain.
 */
import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import { as, day, uniq, uniqEmail, product, type Session } from "../support/api.ts";

let s1: Session, s3: Session, farmer: Session, farmer2: Session, restaurant: Session;

before(async () => {
  [s1, s3, farmer, farmer2, restaurant] = await Promise.all([as("seller", 1), as("seller", 3), as("supplier", 1), as("supplier", 2), as("buyer", 3)]);
});

describe("S7 cross-role trading", () => {
  it("S7.1 a seller buys stock from another seller", async () => {
    const name = uniq("Mango");
    const o = await s3.post("/offers", { product: name, unit: "kg", quantity: 80, unitPrice: 400, availableFrom: day(0) });
    await s3.patch(`/offers/${o.id}`, { status: "OPEN", visibleTo: ["SELLER"] });
    const req = await s1.post("/offer-requests", { offerId: o.id, quantity: 30, date: day(0) });
    const acc = await s3.post(`/offer-requests/${req.id}/accept`);
    assert.equal(acc.status, "ACCEPTED");
    const rec = await s1.post("/stock/seller/receive", { kind: "PURCHASE", id: req.id, mode: "STOCK" });
    assert.ok(rec.lotId);
  });

  it("S7.2 a restaurant buys straight from a farmer, who fills it from a harvested lot; the lot code reaches the restaurant", async () => {
    const name = uniq("Papaya");
    const plan = await farmer.post("/produce-plans", { product: name, unit: "kg", expectedQuantity: 100, harvestFrom: day(0) });
    await farmer.post(`/produce-plans/${plan.id}/status`, { status: "HARVESTED", harvestedQuantity: 100 });
    const lot = (await farmer.get("/stock/lots")).find((l: any) => l.product === name);
    await farmer.patch(`/stock/lots/${lot.id}/inspection`, { quality: "EXCELLENT", bestBefore: day(7) });
    const o = await farmer.post("/offers", { product: name, unit: "kg", quantity: 100, unitPrice: 150, availableFrom: day(0) });
    await farmer.patch(`/offers/${o.id}`, { status: "OPEN", visibleTo: ["BUYER"] });
    const p = await product(restaurant, name);
    const d = await restaurant.post("/demands", { productId: p.id, period: "DAILY", date: day(1), quantity: 25, unit: "kg", fulfillment: "AT_ONCE" });
    const req = await restaurant.post("/offer-requests", { offerId: o.id, demandId: d.id, quantity: 25, date: day(1) });
    await farmer.post(`/offer-requests/${req.id}/accept`);
    const order = (await farmer.get("/orders")).find((x: any) => x.product === name);
    assert.ok(order, "the farmer gets an order to fill");
    await farmer.post(`/orders/${order.id}/stock`, { quantity: 25 });
    await farmer.patch(`/orders/${order.id}`, { status: "DELIVERED" });
    const farmerLot = (await farmer.get("/stock/lots")).find((l: any) => l.id === lot.id);
    assert.equal(farmerLot.remaining, 75);
    const rLot = (await restaurant.get("/stock/lots")).find((l: any) => l.product === name);
    assert.ok(rLot, "restaurant has a lot");
    assert.ok(String(rLot.notes ?? "").includes(lot.code), `restaurant's lot traces back to farmer lot ${lot.code}`);
  });

  it("S7.3 a supplier filling part of a seller's order gets an order of its own to fill from its stock", async () => {
    const name = uniq("Okra");
    // The farmer holds 50 kg.
    const plan = await farmer2.post("/produce-plans", { product: name, unit: "kg", expectedQuantity: 50, harvestFrom: day(0) });
    await farmer2.post(`/produce-plans/${plan.id}/status`, { status: "HARVESTED", harvestedQuantity: 50 });
    const lot = (await farmer2.get("/stock/lots")).find((l: any) => l.product === name);
    await farmer2.patch(`/stock/lots/${lot.id}/inspection`, { quality: "GOOD", bestBefore: day(6) });
    // The seller has an off-market order and posts it to suppliers.
    const trader = await s1.post("/traders", { name: uniq("Canteen"), email: uniqEmail() });
    const order = await s1.post("/orders", { traderId: trader.id, product: name, unit: "kg", quantity: 30, unitPrice: 260, date: day(2) });
    const post = await s1.post("/feed/orders", { orderId: order.id });
    const sr = await farmer2.post("/supply-requests", { postId: post.id, quantity: 30, unitPrice: 180, date: day(1) });
    await s1.post(`/supply-requests/${sr.id}/accept`);
    const mine = (await farmer2.get("/orders")).find((x: any) => x.requestId === sr.id);
    assert.ok(mine, "the supplier has an order for the piece it agreed to supply");
    assert.equal(mine.buyerPieceStatus, "CONFIRMED", "it tracks the seller's piece, not a (missing) buyer supply");
    await farmer2.post(`/orders/${mine.id}/stock`, { quantity: 30 });
    await farmer2.patch(`/orders/${mine.id}`, { status: "DELIVERED" });
    const after = (await farmer2.get("/stock/lots")).find((l: any) => l.id === lot.id);
    assert.equal(after.remaining, 20, "the supplier's stock went down by what it supplied");
  });
});
