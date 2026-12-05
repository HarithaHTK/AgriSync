/**
 * S5 – Marketplace freshness: listings must not sell produce past its end date or a lot's best-before.
 * Time passing is simulated by moving dates into the past in the database (see support/api.ts `sql`).
 */
import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import { as, day, uniq, product, sql, type Session } from "../support/api.ts";

let farmer: Session, seller: Session, hotel: Session, market2: Session;

before(async () => {
  [farmer, seller, hotel, market2] = await Promise.all([as("supplier", 3), as("seller", 3), as("buyer", 1), as("buyer", 2)]);
});

describe("S5 marketplace freshness", () => {
  it("S5.1 a request sent before an offer ended can't be accepted after it ended", async () => {
    const name = uniq("Lettuce");
    const o = await farmer.post("/offers", { product: name, unit: "kg", quantity: 50, unitPrice: 80, availableFrom: day(0), availableUntil: day(2) });
    await farmer.patch(`/offers/${o.id}`, { status: "OPEN", visibleTo: ["SELLER"] });
    const req = await seller.post("/offer-requests", { offerId: o.id, quantity: 20, date: day(1) });
    // Two days pass: the offer's end date is now yesterday.
    await sql("update produce_offers set available_from = $2::date, available_until = $3::date where id = $1", [o.id, day(-5), day(-1)]);
    const r = await farmer.raw("POST", `/offer-requests/${req.id}/accept`);
    assert.equal(r.status, 400, `accepting on an ended offer is refused (got ${r.status})`);
  });

  it("S5.2 excess stock listed from a lot can't be kept on sale past the lot's best-before", async () => {
    const name = uniq("Spinach");
    const p = await product(hotel, name);
    const sellerP = name; // the wholesaler delivers to the hotel through a demand
    const demand = await hotel.post("/demands", { productId: p.id, period: "DAILY", date: day(0), quantity: 40, unit: "kg", fulfillment: "AT_ONCE" });
    const sup = await hotel.post("/supplies", { demandId: demand.id, supplierName: "Local market", date: day(0), quantity: 40, unitPrice: 90 });
    await hotel.patch(`/supplies/${sup.id}/status`, { status: "SUPPLIED", date: day(0) });
    const lot = (await hotel.get("/stock/lots")).find((l: any) => l.product === sellerP);
    await hotel.patch(`/stock/lots/${lot.id}/inspection`, { quality: "GOOD", bestBefore: day(3) });
    await hotel.post(`/stock/lots/${lot.id}/market`, { quantity: 30, unitPrice: 120, visibleTo: ["BUYER"] });
    const offer = (await hotel.get("/offers/mine")).find((o: any) => o.fromLot?.id === lot.id);
    const extend = await hotel.raw("PATCH", `/offers/${offer.id}`, { availableUntil: day(30) });
    assert.equal(extend.status, 400, `extending past best-before is refused (got ${extend.status})`);
    const clear = await hotel.raw("PATCH", `/offers/${offer.id}`, { availableUntil: null });
    assert.equal(clear.status, 400, `removing the end date of perishable stock is refused (got ${clear.status})`);
  });

  it("S5.3 a buyer can't receive expired excess stock through a request sent before expiry", async () => {
    const name = uniq("Herbs");
    const p = await product(hotel, name);
    const demand = await hotel.post("/demands", { productId: p.id, period: "DAILY", date: day(0), quantity: 20, unit: "kg", fulfillment: "AT_ONCE" });
    const sup = await hotel.post("/supplies", { demandId: demand.id, supplierName: "Local market", date: day(0), quantity: 20, unitPrice: 50 });
    await hotel.patch(`/supplies/${sup.id}/status`, { status: "SUPPLIED", date: day(0) });
    const lot = (await hotel.get("/stock/lots")).find((l: any) => l.product === name);
    await hotel.patch(`/stock/lots/${lot.id}/inspection`, { quality: "FAIR", bestBefore: day(1) });
    await hotel.post(`/stock/lots/${lot.id}/market`, { quantity: 20, unitPrice: 40, visibleTo: ["BUYER"] });
    const offer = (await hotel.get("/offers/mine")).find((o: any) => o.fromLot?.id === lot.id);
    const p2 = await product(market2, name);
    const d2 = await market2.post("/demands", { productId: p2.id, period: "DAILY", date: day(1), quantity: 20, unit: "kg", fulfillment: "AT_ONCE" });
    const req = await market2.post("/offer-requests", { offerId: offer.id, demandId: d2.id, quantity: 10, date: day(1) });
    // The lot passes best-before.
    await sql("update stock_lots set best_before = $2::date where id = $1", [lot.id, day(-1)]);
    await sql("update produce_offers set available_from = $2::date, available_until = $3::date where id = $1", [offer.id, day(-3), day(-1)]);
    const r = await hotel.raw("POST", `/offer-requests/${req.id}/accept`);
    assert.equal(r.status, 400, `expired stock can't be sold (got ${r.status})`);
  });

  it("S5.4 expired listings are flagged on the market and can't be requested", async () => {
    const name = uniq("Mint");
    const o = await farmer.post("/offers", { product: name, unit: "kg", quantity: 10, unitPrice: 300, availableFrom: day(0), availableUntil: day(1) });
    await farmer.patch(`/offers/${o.id}`, { status: "OPEN", visibleTo: ["SELLER"] });
    await sql("update produce_offers set available_from = $2::date, available_until = $3::date where id = $1", [o.id, day(-4), day(-2)]);
    const seen = (await seller.get("/offers")).find((x: any) => x.id === o.id);
    assert.ok(!seen || seen.expired === true, "listing is hidden or flagged expired");
    const r = await seller.raw("POST", "/offer-requests", { offerId: o.id, quantity: 5, date: day(0) });
    assert.equal(r.status, 400);
  });
});
