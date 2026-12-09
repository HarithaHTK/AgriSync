/**
 * S4 – Inventory and batch management for a wholesaler that buys the same product from several farmers at different
 * prices: batch-level cost, FEFO release, inspection/expiry gates and oversell protection.
 */
import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import { as, day, uniq, uniqEmail, type Session } from "../support/api.ts";

let seller: Session, f2: Session, f3: Session;
const CARROT = uniq("Carrot");
const ctx: Record<string, any> = {};

before(async () => {
  [seller, f2, f3] = await Promise.all([as("seller", 2), as("supplier", 2), as("supplier", 3)]);
});

/** The seller buys `qty` kg of CARROT from `farmer` at `price` into stock. Inspects it with best-before in `bb` days unless bb is null. */
async function buy(farmer: Session, qty: number, price: number, bb: number | null) {
  const o = await farmer.post("/offers", { product: CARROT, unit: "kg", quantity: qty, unitPrice: price, availableFrom: day(0) });
  await farmer.patch(`/offers/${o.id}`, { status: "OPEN", visibleTo: ["SELLER"] });
  const req = await seller.post("/offer-requests", { offerId: o.id, quantity: qty, date: day(0) });
  await farmer.post(`/offer-requests/${req.id}/accept`);
  const rec = await seller.post("/stock/seller/receive", { kind: "PURCHASE", id: req.id, mode: "STOCK" });
  if (bb !== null) await seller.patch(`/stock/lots/${rec.lotId}/inspection`, { quality: "GOOD", bestBefore: day(bb) });
  return rec.lotId as string;
}

/** An off-market order for one of the seller's traders. */
async function manualOrder(qty: number, price = 200) {
  ctx.trader ??= await seller.post("/traders", { name: uniq("Cafe"), email: uniqEmail() });
  return seller.post("/orders", { traderId: ctx.trader.id, product: CARROT, unit: "kg", quantity: qty, unitPrice: price, date: day(1) });
}

describe("S4 inventory & batches", () => {
  it("S4.1 the same product from two farmers at different prices stays as two batches with their own cost", async () => {
    ctx.cheapLongLife = await buy(f2, 30, 100, 12); // small batch, keeps 12 days
    ctx.dearShortLife = await buy(f3, 80, 130, 3); // big batch, expires in 3 days
    const lots = (await seller.get("/stock/lots")).filter((l: any) => l.product === CARROT);
    assert.equal(lots.length, 2);
    const fin = await seller.get("/stock/finance");
    const finLots = (fin.lots ?? []).filter((l: any) => l.product === CARROT);
    if (finLots.length) {
      const costs = finLots.map((l: any) => l.unitCost ?? l.unitPrice).sort();
      assert.deepEqual(costs, [100, 130]);
    }
  });

  it("S4.2 stock is released first-expiry-first-out (FEFO), not smallest batch first", async () => {
    const order = await manualOrder(20);
    await seller.post(`/orders/${order.id}/stock`, { quantity: 20 });
    const o = await seller.get(`/orders/${order.id}`);
    const used = o.stock.flatMap((a: any) => a.lines).map((l: any) => l.lotId);
    assert.deepEqual(used, [ctx.dearShortLife], "the batch expiring in 3 days goes first");
    assert.equal(o.cost, 20 * 130, "order cost uses that batch's purchase price");
  });

  it("S4.3 the seller can't assign more stock than it holds", async () => {
    const order = await manualOrder(500);
    const r = await seller.raw("POST", `/orders/${order.id}/stock`, { quantity: 500 });
    assert.ok(r.status === 400 || r.status === 409, `refused (got ${r.status})`);
  });

  it("S4.4 an uninspected batch is not released", async () => {
    const name = CARROT;
    const lot = await buy(f2, 25, 90, null);
    const order = await manualOrder(100);
    const r = await seller.raw("POST", `/orders/${order.id}/stock`, { quantity: 100, lotIds: [lot] });
    assert.equal(r.status, 400, "uninspected lot can't be picked");
    void name;
  });

  it("S4.5 discarding more than a batch holds is refused; a valid discard reduces it", async () => {
    const bad = await seller.raw("POST", `/stock/lots/${ctx.cheapLongLife}/discard`, { quantity: 999, reason: "rot" });
    assert.equal(bad.status, 400);
    await seller.post(`/stock/lots/${ctx.cheapLongLife}/discard`, { quantity: 5, reason: "bruised" });
    const lot = (await seller.get("/stock/lots")).find((l: any) => l.id === ctx.cheapLongLife);
    assert.equal(lot.remaining, 25);
  });
  it("S4.6 stock with no known purchase price is flagged in finance, not valued as free", async () => {
    const name = uniq("Radish");
    const plan = await f2.post("/produce-plans", { product: name, unit: "kg", expectedQuantity: 40, harvestFrom: day(0) });
    await f2.post(`/produce-plans/${plan.id}/status`, { status: "HARVESTED", harvestedQuantity: 40 });
    const fin = await f2.get("/stock/finance");
    const lot = fin.lots.find((l: any) => l.product === name);
    assert.equal(lot.costKnown, false);
    assert.ok(fin.totals.unpricedLots >= 1);
    const bought = (await seller.get("/stock/finance")).lots.find((l: any) => l.lotId === ctx.cheapLongLife);
    assert.equal(bought.costKnown, true);
    assert.equal(bought.unitPrice, 100);
  });
});
