/**
 * S23 – Manual requests to a trader who is on AgriSync reach that user: they see it in their received requests and
 * accept or reject it, and the flow continues for the sender. Uses freshly registered accounts.
 */
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { day, Session, uniq, uniqEmail } from "../support/api.ts";

const PW = "Trade@12345";
let buyer: Session, seller: Session, other: Session;
let sellerId = "";
let sellerAsTrader = "";

async function register(prefix: string, accountType: string): Promise<Session> {
  const email = uniqEmail(prefix);
  const s = new Session(email);
  await s.post("/auth/register", { firstName: "Tess", lastName: prefix, email, password: PW, confirmPassword: PW, accountType });
  return s;
}

const sellRequest = (s: Session, traderId: string, qty = 10) =>
  s.post("/trade-requests", { direction: "SELL", traderId, product: uniq("Pumpkin"), unit: "kg", quantity: qty, unitPrice: 75, date: day(2) });

before(async () => {
  [buyer, seller, other] = await Promise.all([register("tr-buyer", "BUYER"), register("tr-seller", "SELLER"), register("tr-other", "SELLER")]);
  sellerId = (await seller.get("/auth/me")).user.id;
  sellerAsTrader = (await buyer.post("/traders/link", { userId: sellerId })).id;
});

describe("S23 received manual requests", () => {
  it("S23.1 the trader sees it (as buying), the sender waits, and the trader's accept continues the flow", async () => {
    const r = await sellRequest(buyer, sellerAsTrader);
    assert.equal(r.traderOnAgriSync, true);
    const received = (await seller.get("/trade-requests/received")).find((x: any) => x.id === r.id);
    assert.ok(received, "the seller sees it");
    assert.equal(received.side, "BUYING", "a SELL to you is your buying");
    assert.equal(received.from.id, (await buyer.get("/auth/me")).user.id);
    assert.equal(received.status, "PENDING");

    assert.equal((await buyer.raw("POST", `/trade-requests/${r.id}/accept`)).status, 400, "the sender can't answer for them");
    assert.equal((await buyer.raw("POST", `/trade-requests/${r.id}/reject`, {})).status, 400);

    const accepted = await seller.post(`/trade-requests/received/${r.id}/accept`);
    assert.equal(accepted.status, "ACCEPTED");
    const mine = (await buyer.get("/trade-requests")).find((x: any) => x.id === r.id);
    assert.equal(mine.status, "ACCEPTED");
    assert.ok(mine.orderId, "the sender now has an off-market order");
    assert.equal((await seller.raw("POST", `/trade-requests/received/${r.id}/accept`)).status, 409, "already decided");
  });

  it("S23.2 the trader rejects with a reason; nobody else can answer", async () => {
    const r = await sellRequest(buyer, sellerAsTrader, 4);
    assert.equal((await other.raw("POST", `/trade-requests/received/${r.id}/accept`)).status, 404, "not sent to them");
    await seller.post(`/trade-requests/received/${r.id}/reject`, { reason: "No room this week" });
    const mine = (await buyer.get("/trade-requests")).find((x: any) => x.id === r.id);
    assert.equal(mine.status, "REJECTED");
    assert.equal(mine.rejectReason, "No room this week");
  });

  it("S23.3 a buying request to them is their selling; a placeholder trader is still answered by the sender", async () => {
    const buy = await seller.post("/traders/link", { userId: (await buyer.get("/auth/me")).user.id });
    const r = await seller.post("/trade-requests", { direction: "BUY", traderId: buy.id, product: uniq("Squash"), unit: "kg", quantity: 6, date: day(2), forStock: true });
    const received = (await buyer.get("/trade-requests/received")).find((x: any) => x.id === r.id);
    assert.equal(received.side, "SELLING");

    const placeholder = await buyer.post("/traders", { name: uniq("Market stall"), email: uniqEmail("stall") });
    const p = await sellRequest(buyer, placeholder.id, 3);
    assert.equal(p.traderOnAgriSync, false);
    assert.equal((await buyer.post(`/trade-requests/${p.id}/accept`)).status, "ACCEPTED", "the sender records it as before");
  });
});
