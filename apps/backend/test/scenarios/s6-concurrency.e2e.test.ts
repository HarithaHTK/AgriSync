/**
 * S6 – Concurrency: several users (or double clicks) acting on the same stock or demand at the same moment must never
 * oversell, double-count or leave records in contradictory states.
 */
import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import { as, day, uniq, uniqEmail, product, race, sql, type Session } from "../support/api.ts";

let farmer: Session, s1: Session, s2: Session, hotel: Session;

before(async () => {
  [farmer, s1, s2, hotel] = await Promise.all([as("supplier", 1), as("seller", 1), as("seller", 2), as("buyer", 1)]);
});

const statuses = (rs: { status: number }[]) => rs.map((r) => r.status).sort();
const okCount = (rs: { ok: boolean }[]) => rs.filter((r) => r.ok).length;

describe("S6 concurrency", () => {
  it("S6.1 a double-clicked accept on one offer request takes the quantity once and makes one deal", async () => {
    const name = uniq("Potato");
    const o = await farmer.post("/offers", { product: name, unit: "kg", quantity: 100, unitPrice: 70, availableFrom: day(0) });
    await farmer.patch(`/offers/${o.id}`, { status: "OPEN", visibleTo: ["BUYER"] });
    const p = await product(hotel, name);
    const d = await hotel.post("/demands", { productId: p.id, period: "DAILY", date: day(2), quantity: 40, unit: "kg", fulfillment: "AT_ONCE" });
    const req = await hotel.post("/offer-requests", { offerId: o.id, demandId: d.id, quantity: 40, date: day(2) });
    const rs = await race(
      () => farmer.raw("POST", `/offer-requests/${req.id}/accept`),
      () => farmer.raw("POST", `/offer-requests/${req.id}/accept`),
      () => farmer.raw("POST", `/offer-requests/${req.id}/accept`),
    );
    assert.equal(okCount(rs), 1, `exactly one accept succeeds (${statuses(rs)})`);
    const [row] = await sql(
      "select o.taken::float, o.available::float, (select count(*)::int from supplies s where s.demand_id = $2) as supplies from produce_offers o where o.id = $1",
      [o.id, d.id],
    );
    assert.deepEqual(row, { taken: 40, available: 60, supplies: 1 }, "one supply for the buyer, 40 kg taken");
  });

  it("S6.2 two buyers' accepts racing for the last 60 kg of an offer can't oversell it", async () => {
    const name = uniq("Potato");
    const o = await farmer.post("/offers", { product: name, unit: "kg", quantity: 60, unitPrice: 70, availableFrom: day(0) });
    await farmer.patch(`/offers/${o.id}`, { status: "OPEN", visibleTo: ["SELLER"] });
    const a = await s1.post("/offer-requests", { offerId: o.id, quantity: 60, date: day(0) });
    const b = await s2.post("/offer-requests", { offerId: o.id, quantity: 60, date: day(0) });
    const rs = await race(
      () => farmer.raw("POST", `/offer-requests/${a.id}/accept`),
      () => farmer.raw("POST", `/offer-requests/${b.id}/accept`),
    );
    assert.equal(okCount(rs), 1, `only one 60 kg deal fits (${statuses(rs)})`);
    assert.ok(rs.every((r) => r.ok || r.status === 400), `the loser gets a clear 400, not a server error (${statuses(rs)})`);
  });

  it("S6.3 accepting two sellers at once can't commit more than a demand needs", async () => {
    const name = uniq("Garlic");
    const p = await product(hotel, name);
    const d = await hotel.post("/demands", { productId: p.id, period: "DAILY", date: day(3), quantity: 200, unit: "kg", fulfillment: "AT_ONCE" });
    const post = await hotel.post("/feed", { demandId: d.id, visibleTo: ["SELLER"] });
    const a = await s1.post("/supply-requests", { postId: post.id, quantity: 150, unitPrice: 300, date: day(3) });
    const b = await s2.post("/supply-requests", { postId: post.id, quantity: 150, unitPrice: 290, date: day(3) });
    const rs = await race(
      () => hotel.raw("POST", `/supply-requests/${a.id}/accept`, {}),
      () => hotel.raw("POST", `/supply-requests/${b.id}/accept`, {}),
    );
    assert.equal(okCount(rs), 1, `only one 150 kg commitment fits a 200 kg demand without force (${statuses(rs)})`);
  });

  it("S6.4 a racing accept and withdraw end in one consistent state", async () => {
    const name = uniq("Garlic");
    const p = await product(hotel, name);
    const d = await hotel.post("/demands", { productId: p.id, period: "DAILY", date: day(3), quantity: 50, unit: "kg", fulfillment: "AT_ONCE" });
    const post = await hotel.post("/feed", { demandId: d.id, visibleTo: ["SELLER"] });
    for (let i = 0; i < 5; i++) {
      const a = await s1.post("/supply-requests", { postId: post.id, quantity: 1, unitPrice: 300, date: day(3) });
      await race(() => hotel.raw("POST", `/supply-requests/${a.id}/accept`, {}), () => s1.raw("POST", `/supply-requests/${a.id}/withdraw`));
      const [row] = await sql(
        "select r.status, (select count(*)::int from seller_orders o where o.request_id = r.id) as orders from supply_requests r where r.id = $1",
        [a.id],
      );
      assert.ok(
        (row.status === "ACCEPTED" && row.orders === 1) || (row.status === "WITHDRAWN" && row.orders === 0),
        `request ${row.status} with ${row.orders} orders is consistent`,
      );
    }
  });

  it("S6.5 two pieces added at once can't over-fill an order", async () => {
    const trader = await s1.post("/traders", { name: uniq("Hotel"), email: uniqEmail() });
    const order = await s1.post("/orders", { traderId: trader.id, product: uniq("Leek"), unit: "kg", quantity: 100, unitPrice: 200, date: day(2) });
    const piece = { supplierName: "Farmer X", quantity: 60, unitPrice: 120, date: day(1) };
    const rs = await race(
      () => s1.raw("POST", `/orders/${order.id}/pieces`, piece),
      () => s1.raw("POST", `/orders/${order.id}/pieces`, piece),
    );
    assert.equal(okCount(rs), 1, `only one 60 kg piece fits a 100 kg order (${statuses(rs)})`);
  });

  it("S6.6 a racing deliver and cancel leave the order in one final state", async () => {
    const trader = await s1.post("/traders", { name: uniq("Hotel"), email: uniqEmail() });
    const order = await s1.post("/orders", { traderId: trader.id, product: uniq("Leek"), unit: "kg", quantity: 10, unitPrice: 200, date: day(2) });
    await s1.post(`/orders/${order.id}/pieces`, { supplierName: "Farmer X", quantity: 10, unitPrice: 120, date: day(1) });
    const rs = await race(
      () => s1.raw("PATCH", `/orders/${order.id}`, { status: "DELIVERED" }),
      () => s1.raw("PATCH", `/orders/${order.id}`, { status: "CANCELLED" }),
    );
    assert.equal(okCount(rs), 1, `exactly one of deliver/cancel wins (${statuses(rs)})`);
  });

  it("S6.7 taking back an unsold market post twice at once returns the stock once", async () => {
    const name = uniq("Beet");
    const p = await product(hotel, name);
    const d = await hotel.post("/demands", { productId: p.id, period: "DAILY", date: day(0), quantity: 50, unit: "kg", fulfillment: "AT_ONCE" });
    const sup = await hotel.post("/supplies", { demandId: d.id, supplierName: "Local", date: day(0), quantity: 50, unitPrice: 60 });
    await hotel.patch(`/supplies/${sup.id}/status`, { status: "SUPPLIED", date: day(0) });
    const lot = (await hotel.get("/stock/lots")).find((l: any) => l.product === name);
    await hotel.patch(`/stock/lots/${lot.id}/inspection`, { quality: "GOOD", bestBefore: day(6) });
    await hotel.post(`/stock/lots/${lot.id}/market`, { quantity: 30, unitPrice: 90, visibleTo: ["BUYER"] });
    const offer = (await hotel.get("/offers/mine")).find((o: any) => o.fromLot?.id === lot.id);
    await race(
      () => hotel.raw("POST", `/stock/market/${offer.id}/take-back`),
      () => hotel.raw("POST", `/stock/market/${offer.id}/take-back`),
      () => hotel.raw("POST", `/stock/market/${offer.id}/take-back`),
    );
    const [row] = await sql("select remaining::float, quantity::float from stock_lots where id = $1", [lot.id]);
    assert.equal(row.remaining, 50, `lot holds 50 kg again, never more (has ${row.remaining})`);
  });
});
