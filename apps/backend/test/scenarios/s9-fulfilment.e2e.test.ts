/**
 * S9 – Demand fulfilment, all the way to the buyer's demand being FULFILLED: one seller, several sources, portioned
 * weekly demands, buying from the market, short deliveries, a seller dropping out, and a stock shortage turned into a
 * demand. Ends by clearing the market: every open demand of the demo buyers is fulfilled through the real flows.
 */
import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import { as, day, uniq, product, type Session } from "../support/api.ts";

let hotel: Session, shop: Session, restaurant: Session, s1: Session, s2: Session, s3: Session, f1: Session, f2: Session, f3: Session;

before(async () => {
  [hotel, shop, restaurant, s1, s2, s3, f1, f2, f3] = await Promise.all([
    as("buyer", 1),
    as("buyer", 2),
    as("buyer", 3),
    as("seller", 1),
    as("seller", 2),
    as("seller", 3),
    as("supplier", 1),
    as("supplier", 2),
    as("supplier", 3),
  ]);
});

// ---- helpers ----

/** The Monday `weeks` weeks from this one, as YYYY-MM-DD. */
function monday(weeks: number) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + weeks * 7);
  return d.toISOString().slice(0, 10);
}
const plus = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

async function demand(buyer: Session, name: string, qty: number, extra: Record<string, unknown> = {}) {
  const p = await product(buyer, name);
  return buyer.post("/demands", { productId: p.id, period: "DAILY", date: day(1), quantity: qty, unit: "kg", fulfillment: "AT_ONCE", ...extra });
}
const demandOf = async (buyer: Session, id: string) => (await buyer.get("/demands")).find((d: any) => d.id === id);
const postOf = async (buyer: Session, demandId: string) => (await buyer.get("/feed/mine")).find((p: any) => p.demandId === demandId);
const orderFor = async (seller: Session, requestId: string) => (await seller.get("/orders")).find((o: any) => o.requestId === requestId);

/**
 * A seller fills an order: whatever isn't assigned yet is bought from a local farm off the platform (a piece), then the
 * order is delivered. Returns the delivered order.
 */
async function fillAndDeliver(seller: Session, orderId: string, unitPrice = 100) {
  const o = await seller.get(`/orders/${orderId}`);
  if (o.unassigned > 0) {
    await seller.post(`/orders/${orderId}/pieces`, { supplierName: "Local farm", quantity: o.unassigned, unitPrice, date: day(0) });
  }
  await seller.patch(`/orders/${orderId}`, { status: "DELIVERED" });
  return seller.get(`/orders/${orderId}`);
}

/** A seller offers `qty` on a buyer's post (optionally one portion); the buyer accepts. Returns the seller's order. */
async function agree(seller: Session, buyer: Session, postId: string, qty: number, price: number, portionId?: string) {
  const sr = await seller.post("/supply-requests", { postId, quantity: qty, unitPrice: price, date: day(0), ...(portionId ? { portionId } : {}) });
  await buyer.post(`/supply-requests/${sr.id}/accept`, {});
  return orderFor(seller, sr.id);
}

/** A farmer's inspected lot of `qty` kg of `name`, from its own harvest. */
async function harvested(farmer: Session, name: string, qty: number) {
  const plan = await farmer.post("/produce-plans", { product: name, unit: "kg", expectedQuantity: qty, harvestFrom: day(0) });
  await farmer.post(`/produce-plans/${plan.id}/status`, { status: "HARVESTED", harvestedQuantity: qty });
  const lot = (await farmer.get("/stock/lots")).find((l: any) => l.product === name);
  await farmer.patch(`/stock/lots/${lot.id}/inspection`, { quality: "GOOD", bestBefore: day(7) });
  return lot;
}

// ---- scenarios ----

describe("S9 demand fulfilment", () => {
  it("F1 one seller fulfils a demand: FULFILLED, post closed, consumption and stock recorded", async () => {
    const name = uniq("Cucumber");
    const d = await demand(hotel, name, 100);
    const post = await hotel.post("/feed", { demandId: d.id, visibleTo: ["SELLER", "SUPPLIER"] });
    const order = await agree(s1, hotel, post.id, 100, 150);
    assert.equal((await demandOf(hotel, d.id)).status, "PENDING", "agreed but not delivered yet");
    await fillAndDeliver(s1, order.id);
    const done = await demandOf(hotel, d.id);
    assert.equal(done.status, "FULFILLED");
    assert.equal(done.supplied, 100);
    assert.equal((await postOf(hotel, d.id)).status, "CLOSED");
    const sup = (await hotel.get(`/supplies?demandId=${d.id}`))[0];
    assert.equal(sup.status, "SUPPLIED");
    assert.ok(sup.consumptionRecordId, "a consumption record was made");
    const lot = (await hotel.get("/stock/lots")).find((l: any) => l.product === name);
    assert.equal(lot.quantity, 100);
  });

  it("F2 a seller (from stock) and a farmer (direct) together fulfil one 200 kg demand", async () => {
    const name = uniq("Pineapple");
    const d = await demand(hotel, name, 200);
    const post = await hotel.post("/feed", { demandId: d.id, visibleTo: ["SELLER", "SUPPLIER"] });
    const o1 = await agree(s1, hotel, post.id, 120, 210);
    // The farmer supplies the other 80 kg directly, from its own harvest.
    await harvested(f1, name, 80);
    const o2 = await agree(f1, hotel, post.id, 80, 180);
    assert.equal((await postOf(hotel, d.id)).remaining, 0, "fully committed: nothing more asked of the market");
    await fillAndDeliver(s1, o1.id);
    const half = await demandOf(hotel, d.id);
    assert.equal(half.status, "PARTIAL");
    assert.equal(half.supplied, 120);
    await f1.post(`/orders/${o2.id}/stock`, { quantity: 80 });
    await f1.patch(`/orders/${o2.id}`, { status: "DELIVERED" });
    const done = await demandOf(hotel, d.id);
    assert.equal(done.status, "FULFILLED");
    assert.equal(done.supplied, 200);
    const farmLeft = (await f1.get("/stock/lots")).filter((l: any) => l.product === name).reduce((n: number, l: any) => n + l.remaining, 0);
    assert.equal(farmLeft, 0, "the farmer's harvest went to the hotel");
  });

  it("F3 a weekly demand in three portions is fulfilled portion by portion by two sellers", async () => {
    const name = uniq("Lime");
    const mon = monday(1);
    const portions = [
      { dueDate: mon, quantity: 30 },
      { dueDate: plus(mon, 2), quantity: 30 },
      { dueDate: plus(mon, 4), quantity: 40 },
    ];
    const d = await demand(restaurant, name, 100, { period: "WEEKLY", date: mon, fulfillment: "PORTIONS", portions });
    const post = await restaurant.post("/feed", { demandId: d.id, visibleTo: ["SELLER"] });
    const [p1, p2, p3] = post.portions;
    const a = await agree(s1, restaurant, post.id, 30, 200, p1.id);
    const b = await agree(s1, restaurant, post.id, 30, 200, p2.id);
    // Asking for more than a portion needs is refused.
    const over = await s2.raw("POST", "/supply-requests", { postId: post.id, portionId: p3.id, quantity: 45, unitPrice: 190, date: day(0) });
    assert.equal(over.status, 400);
    const c = await agree(s2, restaurant, post.id, 40, 190, p3.id);
    await fillAndDeliver(s1, a.id);
    let now = await demandOf(restaurant, d.id);
    assert.equal(now.status, "PARTIAL");
    assert.deepEqual(now.portions.map((p: any) => p.supplied), [30, 0, 0]);
    await fillAndDeliver(s1, b.id);
    await fillAndDeliver(s2, c.id);
    now = await demandOf(restaurant, d.id);
    assert.equal(now.status, "FULFILLED");
    assert.deepEqual(now.portions.map((p: any) => p.supplied), [30, 30, 40]);
  });

  it("F4 a buyer fulfils a demand by buying from the market (a farmer's and a seller's offers)", async () => {
    const name = uniq("Ginger");
    await harvested(f2, name, 40);
    const fo = await f2.post("/offers", { product: name, unit: "kg", quantity: 40, unitPrice: 500, availableFrom: day(0) });
    await f2.patch(`/offers/${fo.id}`, { status: "OPEN", visibleTo: ["BUYER"] });
    const so = await s2.post("/offers", { product: name, unit: "kg", quantity: 50, unitPrice: 560, availableFrom: day(0) });
    await s2.patch(`/offers/${so.id}`, { status: "OPEN", visibleTo: ["BUYER"] });
    const d = await demand(shop, name, 60);
    const r1 = await shop.post("/offer-requests", { offerId: fo.id, demandId: d.id, quantity: 40, date: day(1) });
    const r2 = await shop.post("/offer-requests", { offerId: so.id, demandId: d.id, quantity: 20, date: day(1) });
    await f2.post(`/offer-requests/${r1.id}/accept`);
    await s2.post(`/offer-requests/${r2.id}/accept`);
    // Fully committed: the demand can't be over-requested from the market.
    const extra = await shop.raw("POST", "/offer-requests", { offerId: so.id, demandId: d.id, quantity: 10, date: day(1) });
    assert.equal(extra.status, 400, "nothing more is needed once 60 kg is agreed");
    const fOrder = (await f2.get("/orders")).find((o: any) => o.product === name);
    await f2.post(`/orders/${fOrder.id}/stock`, { quantity: 40 });
    await f2.patch(`/orders/${fOrder.id}`, { status: "DELIVERED" });
    const sOrder = (await s2.get("/orders")).find((o: any) => o.product === name);
    await fillAndDeliver(s2, sOrder.id, 450);
    const done = await demandOf(shop, d.id);
    assert.equal(done.status, "FULFILLED");
    assert.equal(done.supplied, 60);
  });

  it("F5 a short delivery (90 of 100 kg arrive) leaves the demand partial and the 10 kg gap is sourced again", async () => {
    const name = uniq("Melon");
    const d = await demand(hotel, name, 100);
    const post = await hotel.post("/feed", { demandId: d.id, visibleTo: ["SELLER"] });
    const order = await agree(s1, hotel, post.id, 100, 150);
    await fillAndDeliver(s1, order.id);
    // The hotel's receiving clerk counts 90 kg and corrects the delivery.
    const sup = (await hotel.get(`/supplies?demandId=${d.id}`))[0];
    await hotel.patch(`/supplies/${sup.id}`, { quantity: 90 });
    let now = await demandOf(hotel, d.id);
    assert.equal(now.status, "PARTIAL");
    assert.equal(now.supplied, 90);
    const p = await postOf(hotel, d.id);
    assert.equal(p.status, "OPEN", "the post reopens for the missing 10 kg");
    assert.equal(p.remaining, 10);
    const gap = await agree(s3, hotel, post.id, 10, 160);
    await fillAndDeliver(s3, gap.id);
    now = await demandOf(hotel, d.id);
    assert.equal(now.status, "FULFILLED");
    assert.equal(now.supplied, 100);
  });

  it("F6 a seller drops out after agreeing; another seller picks the demand up and fulfils it", async () => {
    const name = uniq("Papaya");
    const d = await demand(shop, name, 70);
    const post = await shop.post("/feed", { demandId: d.id, visibleTo: ["SELLER"] });
    const first = await agree(s1, shop, post.id, 70, 180);
    await s1.patch(`/orders/${first.id}`, { status: "CANCELLED" });
    assert.equal((await postOf(shop, d.id)).remaining, 70);
    const second = await agree(s2, shop, post.id, 70, 185);
    await fillAndDeliver(s2, second.id);
    const done = await demandOf(shop, d.id);
    assert.equal(done.status, "FULFILLED");
    const statuses = (await shop.get(`/supplies?demandId=${d.id}`)).map((s: any) => s.status).sort();
    assert.deepEqual(statuses, ["CANCELLED", "SUPPLIED"]);
  });

  it("F7 a stock shortage becomes a demand; once fulfilled, the need is released from stock", async () => {
    const name = uniq("Rice");
    // The restaurant holds 30 kg but needs 50 kg for an event.
    const d0 = await demand(restaurant, name, 30, { date: day(0) });
    const s0 = await restaurant.post("/supplies", { demandId: d0.id, supplierName: "Mill", date: day(0), quantity: 30, unitPrice: 220 });
    await restaurant.patch(`/supplies/${s0.id}/status`, { status: "SUPPLIED", date: day(0) });
    const lot0 = (await restaurant.get("/stock/lots")).find((l: any) => l.product === name);
    await restaurant.patch(`/stock/lots/${lot0.id}/inspection`, { quality: "GOOD", bestBefore: day(90) });
    const preview = await restaurant.post("/stock/allocate/preview", { product: name, quantity: 50 });
    assert.equal(preview.shortfall, 20);
    // It publishes the 20 kg shortfall as a demand; a seller fulfils it.
    const products = await restaurant.get("/products");
    const p = products.find((x: any) => x.name === name);
    const d = await restaurant.post("/demands", { productId: p.id, period: "DAILY", date: day(0), quantity: 20, unit: "kg", fulfillment: "AT_ONCE" });
    const post = await restaurant.post("/feed", { demandId: d.id, visibleTo: ["SELLER"] });
    const order = await agree(s3, restaurant, post.id, 20, 230);
    await fillAndDeliver(s3, order.id);
    assert.equal((await demandOf(restaurant, d.id)).status, "FULFILLED");
    const lot = (await restaurant.get("/stock/lots")).find((l: any) => l.product === name && l.id !== lot0.id);
    await restaurant.patch(`/stock/lots/${lot.id}/inspection`, { quality: "GOOD", bestBefore: day(90) });
    const used = await restaurant.post("/stock/allocate", { product: name, quantity: 50, reason: "event" });
    assert.equal(used.covered, 50);
    assert.equal(used.shortfall, 0);
  });

  it("F8 once fulfilled, a product no longer shows as needed on the market", async () => {
    const name = uniq("Leek");
    const d = await demand(hotel, name, 25);
    const post = await hotel.post("/feed", { demandId: d.id, visibleTo: ["SELLER"] });
    const needed = async () => ((await s1.get("/market/insights")).products ?? []).find((p: any) => p.product === name)?.needed ?? 0;
    assert.equal(await needed(), 25);
    const order = await agree(s1, hotel, post.id, 25, 120);
    assert.equal(await needed(), 0, "committed: no longer asked of the market");
    await fillAndDeliver(s1, order.id);
    assert.equal(await needed(), 0);
  });
});

describe("S9 market clearing: every open demand of the demo buyers gets fulfilled", () => {
  it("M1 in-flight orders are delivered (or cancelled when their buyer cancelled), demands are sourced, and nothing is left unmet", async () => {
    const buyers = [hotel, shop, restaurant];
    // Buyers hold orders too: for excess stock they sold on the market.
    const suppliers = [s1, s2, s3, f1, f2, f3, ...buyers];
    const problems: string[] = [];

    // 1. Every open order is sourced and delivered, unless its buyer (or the seller, for a supplier's piece) cancelled.
    for (const s of suppliers) {
      for (const o of (await s.get("/orders")).filter((o: any) => o.status === "IN_PROGRESS" || o.status === "READY")) {
        const cancelled =
          o.buyerPieceStatus === "CANCELLED" ||
          (o.source === "MARKET" && !o.buyerPieceStatus && (o.buyerSupplyStatus === null || o.buyerSupplyStatus === "CANCELLED"));
        try {
          if (cancelled) await s.patch(`/orders/${o.id}`, { status: "CANCELLED" });
          else await fillAndDeliver(s, o.id);
        } catch (e) {
          problems.push(`${s.email} order ${o.id} (${o.product}): ${(e as Error).message}`);
        }
      }
    }

    // 2. Each buyer records deliveries it noted down by hand, then whatever is still needed goes to the market and is
    //    fulfilled by a seller.
    for (const b of buyers) {
      for (const sup of await b.get("/supplies")) {
        if (sup.requestId || (sup.status !== "PENDING" && sup.status !== "AGREED")) continue;
        try {
          await b.patch(`/supplies/${sup.id}/status`, { status: "SUPPLIED", date: sup.date <= day(0) ? sup.date : day(0), unitPrice: sup.unitPrice ?? 100 });
        } catch (e) {
          problems.push(`${b.email} supply ${sup.id}: ${(e as Error).message}`);
        }
      }
      for (const d of await b.get("/demands")) {
        if (d.status === "FULFILLED" || d.status === "OVER") continue;
        try {
          let post = await postOf(b, d.id);
          // Offers already waiting on the demand are reviewed first: accepted while they fit, else rejected.
          if (post) {
            const pending = (await b.get("/supply-requests")).filter((r: any) => r.status === "PENDING" && r.postId === post.id);
            for (const r of pending) {
              const ok = await b.raw("POST", `/supply-requests/${r.id}/accept`, {});
              if (ok.ok) {
                // The seller (or farmer) who sent it now has the order: it sources and delivers it.
                for (const x of [s1, s2, s3, f1, f2, f3]) {
                  const o = await orderFor(x, r.id);
                  if (o) await fillAndDeliver(x, o.id);
                }
              } else await b.post(`/supply-requests/${r.id}/reject`, { reason: "No longer needed" });
            }
            post = await postOf(b, d.id);
          }
          if (!post) post = await b.post("/feed", { demandId: d.id, visibleTo: ["SELLER", "SUPPLIER"] });
          const targets = d.fulfillment === "PORTIONS" ? post.portions.filter((p: any) => p.remaining > 0) : [{ id: undefined, remaining: post.remaining }];
          for (const t of targets) {
            if (t.remaining <= 0) continue;
            const order = await agree(s1, b, post.id, t.remaining, 150, t.id);
            await fillAndDeliver(s1, order.id);
          }
        } catch (e) {
          problems.push(`${b.email} demand ${d.product} (${d.id}): ${(e as Error).message}`);
        }
      }
    }

    // 3. The market is clear.
    const unmet: string[] = [];
    for (const b of buyers) {
      for (const d of await b.get("/demands")) {
        if (d.status !== "FULFILLED" && d.status !== "OVER") unmet.push(`${b.email} ${d.product}: ${d.status} ${d.supplied}/${d.quantity}`);
      }
      const open = (await b.get("/feed/mine")).filter((p: any) => p.status === "OPEN" && p.demandId);
      for (const p of open) unmet.push(`${b.email} post ${p.product} still OPEN (${p.remaining} ${p.unit})`);
    }
    for (const s of suppliers) {
      const open = (await s.get("/orders")).filter((o: any) => o.status === "IN_PROGRESS" || o.status === "READY");
      for (const o of open) unmet.push(`${s.email} order ${o.product} still ${o.status}`);
    }
    assert.deepEqual(problems, [], `flows that failed:\n${problems.join("\n")}`);
    assert.deepEqual(unmet, [], `still unmet:\n${unmet.join("\n")}`);
  });
});
