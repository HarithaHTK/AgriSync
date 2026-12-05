/**
 * S2 – The interconnected chain from the QA brief, end to end:
 *  1. a hotel publishes a demand for 200 kg of tomatoes;   2. a wholesaler picks it up;
 *  3. the wholesaler has 100 kg in stock;                   4. it sources the other 100 kg from farmers;
 *  5. the farmer is short and buys from another farmer;     6. the wholesaler consolidates and delivers;
 *  7. the hotel receives and inspects the stock;            8. the hotel lists its excess on the market;
 *  9. a supermarket buys the excess before best-before.
 * Each step asserts the state a real operator would rely on (quantities, stock, traceability).
 */
import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import { as, day, uniq, product, type Session } from "../support/api.ts";

let hotel: Session, market2: Session, wholesaler: Session, farmerA: Session, farmerB: Session, farmerC: Session;
const TOMATO = uniq("Tomato");
const ctx: Record<string, any> = {};

before(async () => {
  [hotel, market2, wholesaler, farmerA, farmerB, farmerC] = await Promise.all([
    as("buyer", 1),
    as("buyer", 2),
    as("seller", 1),
    as("supplier", 1),
    as("supplier", 2),
    as("supplier", 3),
  ]);
});

/** Posts an open offer (in stock, available now) and returns it. */
async function openOffer(s: Session, qty: number, price: number, visibleTo = ["BUYER", "SELLER", "SUPPLIER"]) {
  const o = await s.post("/offers", { product: TOMATO, unit: "kg", quantity: qty, unitPrice: price, availableFrom: day(0) });
  return s.patch(`/offers/${o.id}`, { status: "OPEN", visibleTo });
}

/** Buys `qty` from `seller`'s fresh offer into `buyer`'s own stock, receives and inspects the lot. Returns the lot. */
async function buyIntoStock(buyer: Session, seller: Session, qty: number, price: number, bestBefore: number) {
  const offer = await openOffer(seller, qty, price);
  const req = await buyer.post("/offer-requests", { offerId: offer.id, quantity: qty, date: day(0) });
  await seller.post(`/offer-requests/${req.id}/accept`);
  const rec = await buyer.post("/stock/seller/receive", { kind: "PURCHASE", id: req.id, mode: "STOCK" });
  const lotId = rec.lotId ?? rec.lot?.id;
  await buyer.patch(`/stock/lots/${lotId}/inspection`, { quality: "GOOD", bestBefore: day(bestBefore) });
  return lotId;
}

describe("S2 interconnected supply chain", () => {
  it("step 0: the wholesaler already holds 100 kg of tomatoes (bought from farmer C at 150/kg)", async () => {
    ctx.wholesalerLot = await buyIntoStock(wholesaler, farmerC, 100, 150, 10);
    const lots = await wholesaler.get("/stock/lots");
    const lot = lots.find((l: any) => l.id === ctx.wholesalerLot);
    assert.equal(lot.remaining, 100);
  });

  it("step 1: the hotel publishes a 200 kg demand to sellers and suppliers", async () => {
    const p = await product(hotel, TOMATO);
    ctx.demand = await hotel.post("/demands", { productId: p.id, period: "DAILY", date: day(3), quantity: 200, unit: "kg", fulfillment: "AT_ONCE" });
    ctx.post = await hotel.post("/feed", { demandId: ctx.demand.id, visibleTo: ["SELLER", "SUPPLIER"] });
    assert.equal(ctx.post.remaining, 200);
  });

  it("step 2: the wholesaler finds the demand and the hotel accepts its offer for all 200 kg", async () => {
    const feed = await wholesaler.get("/feed");
    assert.ok(feed.some((p: any) => p.id === ctx.post.id), "wholesaler sees the hotel's demand");
    const sr = await wholesaler.post("/supply-requests", { postId: ctx.post.id, quantity: 200, unitPrice: 220, date: day(3) });
    const acc = await hotel.post(`/supply-requests/${sr.id}/accept`);
    assert.equal(acc.status, "ACCEPTED");
    ctx.order = (await wholesaler.get("/orders")).find((o: any) => o.requestId === sr.id);
    assert.ok(ctx.order, "wholesaler has an order for it");
    // The hotel's demand is now fully committed: other sellers shouldn't be invited to supply it again.
    const post = (await hotel.get("/feed/mine")).find((p: any) => p.id === ctx.post.id);
    assert.equal(post.remaining, 0, "accepted 200 kg commitment closes the demand post");
  });

  it("step 3: the wholesaler assigns its 100 kg from stock to the order", async () => {
    await wholesaler.post(`/orders/${ctx.order.id}/stock`, { quantity: 100 });
    const o = await wholesaler.get(`/orders/${ctx.order.id}`);
    assert.equal(o.fromStock, 100);
    assert.equal(o.unassigned, 100);
  });

  it("step 4-5: farmer A is short (60 kg harvest), buys 40 kg from farmer B, then supplies 100 kg to the order", async () => {
    // Farmer A's own harvest: 60 kg.
    const plan = await farmerA.post("/produce-plans", { product: TOMATO, unit: "kg", expectedQuantity: 60, harvestFrom: day(0) });
    await farmerA.post(`/produce-plans/${plan.id}/status`, { status: "HARVESTED", harvestedQuantity: 60 });
    const harvestLot = (await farmerA.get("/stock/lots")).find((l: any) => l.product === TOMATO);
    await farmerA.patch(`/stock/lots/${harvestLot.id}/inspection`, { quality: "GOOD", bestBefore: day(6) });
    // Farmer A buys 40 kg from farmer B for stock.
    ctx.farmerABought = await buyIntoStock(farmerA, farmerB, 40, 140, 8);
    // The wholesaler publishes the unassigned 100 kg to suppliers.
    const orderPost = await wholesaler.post("/feed/orders", { orderId: ctx.order.id });
    assert.equal(orderPost.remaining, 100);
    const sr = await farmerA.post("/supply-requests", { postId: orderPost.id, quantity: 100, unitPrice: 160, date: day(2) });
    await wholesaler.post(`/supply-requests/${sr.id}/accept`);
    const o = await wholesaler.get(`/orders/${ctx.order.id}`);
    assert.equal(o.unassigned, 0, "order fully assigned: 100 stock + 100 farmer A");
    ctx.piece = o.pieces[0];
    // Farmer A fills its own order for the piece from its two lots (60 kg harvested + 40 kg bought) and ships it.
    const mine = (await farmerA.get("/orders")).find((x: any) => x.requestId === sr.id);
    assert.ok(mine, "farmer A has an order for the piece it agreed to supply");
    await farmerA.post(`/orders/${mine.id}/stock`, { quantity: 100 });
    await farmerA.patch(`/orders/${mine.id}`, { status: "DELIVERED" });
    const lines = (await farmerA.get(`/orders/${mine.id}`)).stock.flatMap((a: any) => a.lines);
    assert.equal(lines.length, 2, "both of farmer A's lots went into the delivery");
  });

  it("step 6: the wholesaler receives farmer A's piece and delivers; the order margin uses batch costs", async () => {
    await wholesaler.post("/stock/seller/receive", { kind: "PIECE", id: ctx.piece.id, mode: "DIRECT" });
    await wholesaler.patch(`/orders/${ctx.order.id}`, { status: "DELIVERED" });
    const o = await wholesaler.get(`/orders/${ctx.order.id}`);
    assert.equal(o.status, "DELIVERED");
    assert.equal(o.revenue, 200 * 220);
    assert.equal(o.cost, 100 * 150 + 100 * 160, "cost = stock batch @150 + farmer A piece @160");
    assert.equal(o.margin, 200 * 220 - (100 * 150 + 100 * 160));
    const lot = (await wholesaler.get("/stock/lots?view=HISTORY")).concat(await wholesaler.get("/stock/lots")).find((l: any) => l.id === ctx.wholesalerLot);
    assert.equal(lot.remaining, 0, "wholesaler's stock batch is used up");
  });

  it("step 7: the hotel receives 200 kg as a traceable stock lot and inspects it", async () => {
    const lots = await hotel.get("/stock/lots");
    const lot = lots.find((l: any) => l.product === TOMATO);
    assert.ok(lot, "hotel has a lot for the delivery");
    assert.equal(lot.quantity, 200);
    ctx.hotelLot = lot;
    await hotel.patch(`/stock/lots/${lot.id}/inspection`, { quality: "GOOD", bestBefore: day(5) });
  });

  it("step 8: the hotel uses 120 kg, then lists its 80 kg excess on the market", async () => {
    await hotel.post("/stock/allocate", { product: TOMATO, quantity: 120, reason: "kitchen" });
    await hotel.post(`/stock/lots/${ctx.hotelLot.id}/market`, { quantity: 80, unitPrice: 200, visibleTo: ["BUYER", "SELLER"] });
    ctx.excessOffer = (await hotel.get("/offers/mine")).find((o: any) => o.fromLot?.id === ctx.hotelLot.id);
    assert.ok(ctx.excessOffer, "the lot's market post shows in the hotel's offers");
    const lot = (await hotel.get("/stock/lots")).concat(await hotel.get("/stock/lots?view=HISTORY")).find((l: any) => l.id === ctx.hotelLot.id);
    assert.equal(lot.remaining, 0, "80 kg set aside for the market, nothing left loose");
  });

  it("step 9: a supermarket buys 50 kg of the hotel's excess before best-before", async () => {
    const offerId = ctx.excessOffer.id;
    const seen = (await market2.get("/offers")).find((o: any) => o.id === offerId);
    assert.ok(seen, "supermarket sees the hotel's excess");
    const p = await product(market2, TOMATO);
    const d = await market2.post("/demands", { productId: p.id, period: "DAILY", date: day(1), quantity: 50, unit: "kg", fulfillment: "AT_ONCE" });
    const req = await market2.post("/offer-requests", { offerId, demandId: d.id, quantity: 50, date: day(1) });
    const acc = await hotel.post(`/offer-requests/${req.id}/accept`);
    assert.equal(acc.status, "ACCEPTED");
    const offer = (await hotel.get("/offers/mine")).find((o: any) => o.id === offerId);
    assert.equal(offer.available, 30);
    // The hotel delivers: the 50 kg was already set aside from its lot, so the order is sourced as it stands.
    const sale = (await hotel.get("/orders")).find((o: any) => o.product === TOMATO);
    assert.equal(sale.unassigned, 0, "excess-stock sale is sourced from the lot it was posted from");
    assert.equal(sale.cost, 50 * 220, "its cost is what the hotel paid for that lot");
    assert.equal(sale.margin, 50 * (200 - 220), "selling excess below cost shows as a loss (better than waste)");
    await hotel.patch(`/orders/${sale.id}`, { status: "DELIVERED" });
    const fulfilled = (await market2.get("/demands")).find((x: any) => x.id === d.id);
    assert.equal(fulfilled.status, "FULFILLED", "the supermarket's demand is fulfilled");
    const lot = (await market2.get("/stock/lots")).find((l: any) => l.product === TOMATO);
    assert.ok(String(lot.notes).includes(ctx.hotelLot.code), "the supermarket's lot traces back to the hotel's lot");
  });

  it("traceability: farmer A's stock is drawn down for the 100 kg it supplied, and its lot codes reach the wholesaler's piece", async () => {
    // Farmer A had 60 kg harvested + 40 kg bought = 100 kg, and supplied 100 kg to the wholesaler's order.
    const lots = await farmerA.get("/stock/lots");
    const left = lots.filter((l: any) => l.product === TOMATO).reduce((n: number, l: any) => n + l.remaining, 0);
    assert.equal(left, 0, `farmer A's tomato stock should be used up after supplying 100 kg (has ${left} kg left)`);
    const o = await wholesaler.get(`/orders/${ctx.order.id}`);
    assert.match(o.pieces[0].notes ?? "", /From supplier lots: /);
  });
});
