/**
 * S21 – Manual buying requests: a supply added by hand on Supply & demand is also a buying request (fromSupply,
 * shown as Manual) whose status follows the supply, and acting on the request moves the supply. Uses a freshly
 * registered buyer, so it doesn't depend on the demo users.
 */
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { day, product, Session, uniq, uniqEmail } from "../support/api.ts";

const PW = "Manual@12345";
let buyer: Session;

before(async () => {
  const email = uniqEmail("manual-buyer");
  buyer = new Session(email);
  await buyer.post("/auth/register", { firstName: "Mia", lastName: "Manual", email, password: PW, confirmPassword: PW, accountType: "BUYER" });
});

async function demand(qty = 30) {
  const p = await product(buyer, uniq("Carrots"));
  return buyer.post("/demands", { productId: p.id, period: "DAILY", date: day(1), quantity: qty, unit: "kg", fulfillment: "AT_ONCE" });
}
const requestFor = async (supplyId: string) =>
  (await buyer.get("/trade-requests?direction=BUY")).find((r: any) => r.supplyId === supplyId);

describe("S21 manual buying requests", () => {
  it("S21.1 adding a supply by hand adds a pending Manual request, with a trader for a typed name", async () => {
    const d = await demand();
    const name = uniq("Roadside stall");
    const s = await buyer.post("/supplies", { demandId: d.id, supplierName: name, date: day(1), quantity: 10, unitPrice: 120 });
    const r = await requestFor(s.id);
    assert.ok(r, "a request is linked to the supply");
    assert.equal(r.fromSupply, true);
    assert.equal(r.direction, "BUY");
    assert.equal(r.status, "PENDING");
    assert.equal(r.supplyStatus, "PENDING");
    assert.equal(r.demandId, d.id);
    assert.equal(r.quantity, 10);
    assert.equal(r.trader.name, name);
    assert.equal(s.traderId, r.trader.id, "the supply points at the same trader");
    assert.ok((await buyer.get("/traders")).some((t: any) => t.id === r.trader.id), "the trader is in the list");

    // Editing the supply keeps the request in step.
    await buyer.patch(`/supplies/${s.id}`, { quantity: 12 });
    assert.equal((await requestFor(s.id)).quantity, 12);
  });

  it("S21.2 the request follows the supply: Agreed → Accepted, Supplied → received, Cancelled → Cancelled", async () => {
    const d = await demand();
    const s = await buyer.post("/supplies", { demandId: d.id, supplierName: uniq("Farm"), date: day(0), quantity: 8, unitPrice: 100 });
    await buyer.patch(`/supplies/${s.id}/status`, { status: "AGREED" });
    assert.equal((await requestFor(s.id)).status, "ACCEPTED");

    await buyer.patch(`/supplies/${s.id}/status`, { status: "SUPPLIED", date: day(0) });
    let r = await requestFor(s.id);
    assert.equal(r.status, "ACCEPTED");
    assert.ok(r.receivedAt, "received");
    assert.equal(r.supplyStatus, "SUPPLIED");

    await buyer.patch(`/supplies/${s.id}/status`, { status: "CANCELLED" });
    r = await requestFor(s.id);
    assert.equal(r.status, "CANCELLED");
    assert.equal(r.receivedAt, null, "no longer received");
  });

  it("S21.3 acting on the request moves the supply; deleting the supply removes the request", async () => {
    const d = await demand();
    const a = await buyer.post("/supplies", { demandId: d.id, supplierName: uniq("A"), date: day(1), quantity: 5 });
    const ra = await requestFor(a.id);
    await buyer.post(`/trade-requests/${ra.id}/accept`);
    assert.equal((await buyer.get("/supplies")).find((x: any) => x.id === a.id).status, "AGREED", "accepted → supply Agreed");

    const b = await buyer.post("/supplies", { demandId: d.id, supplierName: uniq("B"), date: day(1), quantity: 5 });
    const rb = await requestFor(b.id);
    await buyer.patch(`/trade-requests/${rb.id}`, { quantity: 6, unitPrice: 90 });
    const sb = (await buyer.get("/supplies")).find((x: any) => x.id === b.id);
    assert.equal(sb.quantity, 6, "editing the request edits the supply");
    assert.equal(sb.unitPrice, 90);
    await buyer.post(`/trade-requests/${rb.id}/withdraw`, {});
    assert.equal((await buyer.get("/supplies")).find((x: any) => x.id === b.id).status, "CANCELLED", "withdrawn → supply Cancelled");
    assert.equal((await requestFor(b.id)).status, "WITHDRAWN");

    const c = await buyer.post("/supplies", { demandId: d.id, supplierName: uniq("C"), date: day(1), quantity: 5 });
    const rc = await requestFor(c.id);
    await buyer.del(`/supplies/${c.id}`);
    assert.ok(!(await buyer.get("/trade-requests?direction=BUY")).some((r: any) => r.id === rc.id), "gone with its supply");
  });

  it("S21.4 an off-market request accepted the usual way still creates its supply, and isn't Manual", async () => {
    const d = await demand();
    const t = await buyer.post("/traders", { name: uniq("Wholesale"), email: uniqEmail("ws") });
    const r = await buyer.post("/trade-requests", {
      direction: "BUY",
      traderId: t.id,
      product: d.product,
      unit: "kg",
      quantity: 7,
      unitPrice: 80,
      date: day(1),
      demandId: d.id,
    });
    assert.equal(r.fromSupply, false);
    const accepted = await buyer.post(`/trade-requests/${r.id}/accept`);
    assert.ok(accepted.supplyId, "a supply was created");
    assert.equal(accepted.supplyStatus, "PENDING");
    await buyer.patch(`/supplies/${accepted.supplyId}/status`, { status: "CANCELLED" });
    assert.equal((await requestFor(accepted.supplyId)).status, "CANCELLED", "its supply's cancellation shows on it");
  });
});
