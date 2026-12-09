/**
 * S8 – Waste: produce that spoils or passes best-before. Every kilogram must end up in exactly one place (in stock,
 * used, on the market, sold or wasted), waste must be visible with its reason and cost, and spoiled stock must never be
 * used or sold.
 */
import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import { as, day, uniq, uniqEmail, product, race, sql, type Session } from "../support/api.ts";

let shop: Session, other: Session, seller: Session, farmer: Session;

before(async () => {
  [shop, other, seller, farmer] = await Promise.all([as("buyer", 2), as("buyer", 3), as("seller", 3), as("supplier", 3)]);
});

/** The supermarket receives `qty` kg of a new product at `price`/kg and inspects it (best-before in `bb` days). */
async function received(qty: number, price: number, bb: number) {
  const name = uniq("Banana");
  const p = await product(shop, name);
  const d = await shop.post("/demands", { productId: p.id, period: "DAILY", date: day(0), quantity: qty, unit: "kg", fulfillment: "AT_ONCE" });
  const s = await shop.post("/supplies", { demandId: d.id, supplierName: "Wholesale market", date: day(0), quantity: qty, unitPrice: price });
  await shop.patch(`/supplies/${s.id}/status`, { status: "SUPPLIED", date: day(0) });
  const lot = (await shop.get("/stock/lots")).find((l: any) => l.product === name);
  await shop.patch(`/stock/lots/${lot.id}/inspection`, { quality: "GOOD", bestBefore: day(bb) });
  return { name, lot, productId: p.id };
}

const lotOf = async (s: Session, id: string) =>
  (await s.get("/stock/lots")).concat(await s.get("/stock/lots?view=HISTORY")).find((l: any) => l.id === id);
const financeLot = async (s: Session, id: string) => (await s.get("/stock/finance")).lots.find((l: any) => l.lotId === id);
const insight = async (s: Session, name: string) => (await s.get("/stock/insights")).find((r: any) => r.product === name);
/** Every unit of a lot is accounted for: what's left plus every release that wasn't undone equals what came in. */
async function balanced(lotId: string) {
  const [row] = await sql(
    `select l.quantity::float q, l.remaining::float r,
            coalesce((select sum(quantity) from stock_releases where lot_id = l.id and cancelled_at is null), 0)::float released
       from stock_lots l where l.id = $1`,
    [lotId],
  );
  return row;
}
const expire = async (lotId: string) => {
  await sql("update stock_lots set best_before = $2::date where id = $1", [lotId, day(-1)]);
  await sql("update produce_offers set available_from = least(available_from, $2::date), available_until = $2::date where stock_lot_id = $1", [lotId, day(-1)]);
};

describe("S8 waste", () => {
  it("S8.1 a partial discard (bruised fruit) is recorded with reason, lot code and cost, and shows in insights", async () => {
    const { name, lot } = await received(50, 120, 6);
    await shop.post(`/stock/lots/${lot.id}/discard`, { quantity: 8, reason: "bruised in transit" });
    assert.equal((await lotOf(shop, lot.id)).remaining, 42);
    const w = (await shop.get("/stock/waste")).find((r: any) => r.lotId === lot.id);
    assert.ok(w, "waste list has the discard");
    assert.equal(w.quantity, 8);
    assert.equal(w.reason, "bruised in transit");
    assert.equal(w.lotCode, lot.code);
    assert.equal(w.quality, "GOOD");
    assert.equal((await financeLot(shop, lot.id)).wasteCost, 8 * 120);
    const i = await insight(shop, name);
    assert.equal(i.discarded, 8);
    assert.equal(i.wastePct, 16);
    assert.deepEqual(await balanced(lot.id), { q: 50, r: 42, released: 8 });
  });

  it("S8.2 invalid discards are refused", async () => {
    const { lot } = await received(10, 100, 5);
    for (const q of [0, -1, 11]) {
      const r = await shop.raw("POST", `/stock/lots/${lot.id}/discard`, { quantity: q, reason: "x" });
      assert.equal(r.status, 400, `discarding ${q} kg of 10 kg is refused (got ${r.status})`);
    }
    const noReason = await shop.raw("POST", `/stock/lots/${lot.id}/discard`, { quantity: 1 });
    assert.equal(noReason.status, 400, "a discard needs a reason");
  });

  it("S8.3 a lot past best-before can't be used or sold, counts as waste, and wasting it doesn't count it twice", async () => {
    const { name, lot } = await received(40, 100, 4);
    await shop.post(`/stock/lots/${lot.id}/discard`, { quantity: 5, reason: "split skins" });
    await expire(lot.id);
    assert.equal((await lotOf(shop, lot.id)).state, "EXPIRED");
    const use = await shop.post("/stock/allocate/preview", { product: name, quantity: 10 });
    assert.equal(use.covered, 0, "expired stock isn't released");
    const sell = await shop.raw("POST", `/stock/lots/${lot.id}/market`, { quantity: 10, unitPrice: 50, visibleTo: ["BUYER"] });
    assert.equal(sell.status, 400, "expired stock can't be put on the market");
    assert.equal((await financeLot(shop, lot.id)).wasted, 40, "5 discarded + 35 expired = 40 kg wasted");
    assert.equal((await insight(shop, name)).expired, 35);
    await shop.post(`/stock/lots/${lot.id}/waste`, {});
    const f = await financeLot(shop, lot.id);
    assert.equal(f.wasted, 40, "moving the expired 35 kg to waste doesn't count it again");
    assert.equal(f.wasteCost, 40 * 100);
    const w = (await shop.get("/stock/waste")).filter((r: any) => r.lotId === lot.id).map((r: any) => [r.quantity, r.reason]);
    assert.deepEqual(w.sort(), [[35, "Past best-before"], [5, "split skins"]].sort());
    assert.deepEqual(await balanced(lot.id), { q: 40, r: 0, released: 40 });
  });

  it("S8.4 unsold stock on a market post that passed best-before counts as waste, not as 'on the market'", async () => {
    const { lot } = await received(30, 100, 3);
    await shop.post(`/stock/lots/${lot.id}/market`, { quantity: 20, unitPrice: 130, visibleTo: ["BUYER"] });
    await expire(lot.id);
    const f = await financeLot(shop, lot.id);
    assert.equal(f.onMarket, 0, "nothing expired is still 'on the market'");
    assert.equal(f.wasted, 30, "the 10 kg left in the lot and the 20 kg unsold post have both gone off");
    assert.equal(f.wasteCost, 30 * 100);
  });

  it("S8.5 an expired market post can be taken back and wasted", async () => {
    const { lot } = await received(30, 100, 3);
    await shop.post(`/stock/lots/${lot.id}/market`, { quantity: 20, unitPrice: 130, visibleTo: ["BUYER"] });
    await expire(lot.id);
    const offer = (await shop.get("/offers/mine")).find((o: any) => o.fromLot?.id === lot.id);
    await shop.post(`/stock/market/${offer.id}/take-back`);
    assert.equal((await lotOf(shop, lot.id)).remaining, 30);
    await shop.post(`/stock/lots/${lot.id}/waste`, { reason: "Past best-before" });
    assert.equal((await financeLot(shop, lot.id)).wasted, 30);
    assert.deepEqual(await balanced(lot.id), { q: 30, r: 0, released: 30 });
  });

  it("S8.6 wasting a spoiled lot also takes its unsold market stock off sale (sold stock stays sold)", async () => {
    const { name, lot } = await received(50, 100, 6);
    await shop.post(`/stock/lots/${lot.id}/market`, { quantity: 30, unitPrice: 140, visibleTo: ["BUYER"] });
    const offer = (await shop.get("/offers/mine")).find((o: any) => o.fromLot?.id === lot.id);
    // The restaurant buys 10 kg before the spoilage is found; another 5 kg request is still pending.
    const p = await product(other, name);
    const d = await other.post("/demands", { productId: p.id, period: "DAILY", date: day(1), quantity: 15, unit: "kg", fulfillment: "AT_ONCE" });
    const sold = await other.post("/offer-requests", { offerId: offer.id, demandId: d.id, quantity: 10, date: day(1) });
    await shop.post(`/offer-requests/${sold.id}/accept`);
    const pending = await other.post("/offer-requests", { offerId: offer.id, demandId: d.id, quantity: 5, date: day(1) });
    // Mould is found: the whole batch is wasted.
    await shop.post(`/stock/lots/${lot.id}/waste`, { reason: "mould" });
    const o = (await shop.get("/offers/mine")).find((x: any) => x.id === offer.id);
    assert.equal(o.status, "CLOSED", "the spoiled batch is off the market");
    assert.equal(o.available, 0);
    assert.equal(o.taken, 10, "the 10 kg already sold stays sold (the seller deals with that buyer)");
    const pr = (await other.get("/offer-requests/mine")).find((r: any) => r.id === pending.id);
    assert.equal(pr.status, "CANCELLED", "the pending request is cancelled");
    const f = await financeLot(shop, lot.id);
    assert.equal(f.wasted, 40, "20 kg in the lot + 20 kg unsold on the market");
    assert.deepEqual(await balanced(lot.id), { q: 50, r: 0, released: 50 });
  });

  it("S8.7 a seller's discarded stock can't then be assigned to an order", async () => {
    const name = uniq("Avocado");
    const o = await farmer.post("/offers", { product: name, unit: "kg", quantity: 40, unitPrice: 300, availableFrom: day(0) });
    await farmer.patch(`/offers/${o.id}`, { status: "OPEN", visibleTo: ["SELLER"] });
    const req = await seller.post("/offer-requests", { offerId: o.id, quantity: 40, date: day(0) });
    await farmer.post(`/offer-requests/${req.id}/accept`);
    const { lotId } = await seller.post("/stock/seller/receive", { kind: "PURCHASE", id: req.id, mode: "STOCK" });
    await seller.patch(`/stock/lots/${lotId}/inspection`, { quality: "FAIR", bestBefore: day(4) });
    await seller.post(`/stock/lots/${lotId}/discard`, { quantity: 15, reason: "overripe" });
    const trader = await seller.post("/traders", { name: uniq("Juice bar"), email: uniqEmail() });
    const order = await seller.post("/orders", { traderId: trader.id, product: name, unit: "kg", quantity: 30, unitPrice: 420, date: day(1) });
    const r = await seller.raw("POST", `/orders/${order.id}/stock`, { quantity: 30 });
    assert.ok(r.status === 400 || r.status === 409, `only 25 kg is left, so 30 kg can't be assigned (got ${r.status})`);
    await seller.post(`/orders/${order.id}/stock`, { quantity: 25 });
    const fin = await financeLot(seller, lotId);
    assert.equal(fin.wasteCost, 15 * 300);
  });

  it("S8.8 a discard racing a full waste never wastes more than the lot held", async () => {
    const { lot } = await received(20, 100, 5);
    await race(
      () => shop.raw("POST", `/stock/lots/${lot.id}/waste`, { reason: "dropped" }),
      () => shop.raw("POST", `/stock/lots/${lot.id}/discard`, { quantity: 15, reason: "bruised" }),
      () => shop.raw("POST", `/stock/lots/${lot.id}/discard`, { quantity: 15, reason: "bruised" }),
    );
    const b = await balanced(lot.id);
    assert.equal(b.r + b.released, 20, `remaining ${b.r} + wasted ${b.released} = 20 kg`);
    assert.ok(b.r >= 0);
  });
});
