/**
 * S22 – Stock added by hand: a buyer adds a lot into In stock, Extra or Waste on My stocks, and from there it follows
 * the same flow as delivered stock (quality check, market post, waste). Uses freshly registered accounts.
 */
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { day, product, Session, uniq, uniqEmail } from "../support/api.ts";

const PW = "Stock@12345";
let buyer: Session;
let seller: Session;

async function register(prefix: string, accountType: string): Promise<Session> {
  const email = uniqEmail(prefix);
  const s = new Session(email);
  await s.post("/auth/register", { firstName: "Sam", lastName: prefix, email, password: PW, confirmPassword: PW, accountType });
  return s;
}

before(async () => {
  [buyer, seller] = await Promise.all([register("stock-buyer", "BUYER"), register("stock-seller", "SELLER")]);
});

const check = (bestBefore = day(5)) => ({ quality: "GOOD", bestBefore });

describe("S22 stock added by hand", () => {
  it("S22.1 In stock: awaiting a check without one, checked with one, and it can go on the market", async () => {
    const p = await product(buyer, uniq("Potatoes"));
    const plain = await buyer.post("/stock/lots", { bucket: "IN_STOCK", productId: p.id, quantity: 40 });
    assert.equal(plain.manual, true);
    assert.equal(plain.state, "AWAITING_INSPECTION");
    assert.equal(plain.supplierName, "Added by hand");
    assert.equal(plain.unit, p.unit);

    const checked = await buyer.post("/stock/lots", { bucket: "IN_STOCK", productId: p.id, quantity: 30, supplierName: "Hill Farm", inspection: check() });
    assert.equal(checked.quality, "GOOD");
    assert.equal(checked.state, "FRESH");

    const after = await buyer.post(`/stock/lots/${checked.id}/market`, { quantity: 10, unitPrice: 150, visibleTo: ["BUYER", "SELLER"] });
    assert.equal(after.remaining, 20, "the posted quantity is set aside");
    assert.equal(after.onMarket, 10);
    assert.ok((await buyer.get("/offers/mine")).some((o: any) => o.fromLot?.code === checked.code && o.status === "OPEN"), "an open offer from the lot");
  });

  it("S22.2 Extra: checked and extra from the day it's stocked; needs a quality check", async () => {
    const p = await product(buyer, uniq("Onions"));
    const extra = await buyer.post("/stock/lots", { bucket: "EXTRA", productId: p.id, quantity: 12, inspection: check() });
    assert.equal(extra.state, "EXTRA");
    assert.equal(extra.sellFrom, day(0));
    assert.equal((await buyer.raw("POST", "/stock/lots", { bucket: "EXTRA", productId: p.id, quantity: 5 })).status, 400);
  });

  it("S22.3 Waste: recorded straight to waste", async () => {
    const p = await product(buyer, uniq("Cabbage"));
    const lot = await buyer.post("/stock/lots", { bucket: "WASTE", productId: p.id, quantity: 7, wasteReason: "Spoiled on arrival" });
    assert.equal(lot.remaining, 0);
    const waste = await buyer.get("/stock/waste");
    assert.ok(waste.some((w: any) => w.lotCode === lot.code || w.code === lot.code || w.lotId === lot.id), "a waste record for the lot");
  });

  it("S22.4 bad input leaves nothing behind", async () => {
    const p = await product(buyer, uniq("Garlic"));
    const before = (await buyer.get("/stock/lots")).length;
    assert.equal((await buyer.raw("POST", "/stock/lots", { bucket: "IN_STOCK", productId: p.id, quantity: 5, stockedAt: day(2) })).status, 400, "future day");
    const bad = await buyer.raw("POST", "/stock/lots", { bucket: "IN_STOCK", productId: p.id, quantity: 5, stockedAt: day(-1), inspection: check(day(-3)) });
    assert.equal(bad.status, 400, "best-before before the stocked day");
    assert.equal((await buyer.get("/stock/lots")).length, before, "no lot left behind");
  });

  it("S22.5 sellers and suppliers add stock the same way", async () => {
    const sp = await product(seller, uniq("Leeks"));
    const lot = await seller.post("/stock/lots", { bucket: "IN_STOCK", productId: sp.id, quantity: 15, supplierName: "Own farm", inspection: check() });
    assert.equal(lot.manual, true);
    assert.equal(lot.state, "FRESH");
    const posted = await seller.post(`/stock/lots/${lot.id}/market`, { quantity: 5, unitPrice: 90, visibleTo: ["BUYER"] });
    assert.equal(posted.onMarket, 5);

    const farmer = await register("stock-farmer", "SUPPLIER");
    const fp = await product(farmer, uniq("Chillies"));
    const wasted = await farmer.post("/stock/lots", { bucket: "WASTE", productId: fp.id, quantity: 2, wasteReason: "Bruised" });
    assert.equal(wasted.remaining, 0);
  });
});
