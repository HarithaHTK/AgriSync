/**
 * S12 – Location insights (the Weather map): your traders' locations and the whole market's, with nothing that identifies
 * anyone in the market view. Uses freshly registered accounts so demo users are never modified.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { day, Session, uniq } from "../support/api.ts";

const PW = "Location@12345";

async function register(prefix: string, accountType: "BUYER" | "SELLER" | "SUPPLIER"): Promise<Session> {
  const email = `${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}@test.com`;
  const s = new Session(email);
  await s.post("/auth/register", { firstName: "Map", lastName: prefix, email, password: PW, confirmPassword: PW, accountType });
  return s;
}

const farm = {
  name: "Home farm",
  address: "12 Temple Rd, Dambulla 21100, Sri Lanka",
  addressLine1: "12 Temple Rd",
  city: "Dambulla",
  district: "Matale",
  province: "Central",
  latitude: 7.873456,
  longitude: 80.651234,
};

const PRIVATE_KEYS = ["id", "name", "address", "addressLine1", "addressLine2", "placeId", "userId", "email", "isDefault"];

describe("S12 location insights", () => {
  it("S12.1 the market view shows other users' locations with only the side and a rounded position", async () => {
    const [me, supplier, buyer] = await Promise.all([register("m1a", "SELLER"), register("m1b", "SUPPLIER"), register("m1c", "BUYER")]);
    const tag = uniq("Spot");
    await me.post("/locations", { ...farm, name: `${tag} mine`, latitude: 7.111111, longitude: 80.111111 });
    await supplier.post("/locations", { ...farm, name: `${tag} supplier` });
    await buyer.post("/locations", { ...farm, name: `${tag} buyer`, latitude: 7.876543, longitude: 80.654321 });

    const market = await me.get("/locations/market");
    for (const l of market) for (const k of PRIVATE_KEYS) assert.ok(!(k in l), `market location has no ${k}`);
    // Earlier runs may have left locations at the same spot, so compare what you see with what someone else sees there.
    const atMine = (rows: any[]) => rows.filter((l) => l.latitude === 7.11 && l.longitude === 80.11).length;
    assert.equal(atMine(await supplier.get("/locations/market")), atMine(market) + 1, "your own locations aren't in your market view");
    const s = market.find((l: any) => l.latitude === 7.87 && l.longitude === 80.65 && l.side === "SELLER");
    assert.ok(s, "the supplier's location is rounded and marked SELLER");
    assert.deepEqual([s.city, s.district, s.province], ["Dambulla", "Matale", "Central"]);
    assert.ok(market.some((l: any) => l.latitude === 7.88 && l.longitude === 80.65 && l.side === "BUYER"), "the buyer's location is marked BUYER");
  });

  it("S12.2 the traders view shows only your linked traders' locations", async () => {
    const [farmer, seller, stranger] = await Promise.all([register("t2a", "SUPPLIER"), register("t2b", "SELLER"), register("t2c", "BUYER")]);
    await seller.post("/locations", { ...farm, name: "Seller shop" });
    await stranger.post("/locations", { ...farm, name: "Stranger shop" });
    assert.deepEqual(await farmer.get("/locations/traders"), [], "no traders yet");

    // A sale from the farmer's offer makes the seller one of the farmer's traders.
    const o = await farmer.post("/offers", { product: uniq("Beans"), unit: "kg", quantity: 50, unitPrice: 80, availableFrom: day(0), availableUntil: day(5) });
    await farmer.patch(`/offers/${o.id}`, { status: "OPEN", visibleTo: ["SELLER"] });
    const req = await seller.post("/offer-requests", { offerId: o.id, quantity: 10, date: day(1) });
    await farmer.post(`/offer-requests/${req.id}/accept`);
    const trader = (await farmer.get("/traders")).find((t: any) => t.userId);
    assert.ok(trader, "the seller was added to the farmer's traders");

    const locations = await farmer.get("/locations/traders");
    assert.equal(locations.length, 1);
    const [l] = locations;
    assert.equal(l.traderId, trader.id);
    assert.equal(l.traderName, trader.name);
    assert.equal(l.side, "SELLER");
    assert.deepEqual([l.latitude, l.longitude], [7.87, 80.65]);
    for (const k of PRIVATE_KEYS) assert.ok(!(k in l), `trader location has no ${k}`);
    assert.deepEqual(await stranger.get("/locations/traders"), [], "nobody else sees them");
  });

  it("S12.3 weather needs a known view, and says so when Google isn't set up", async () => {
    const s = await register("w3", "SELLER");
    assert.equal((await s.raw("GET", "/weather?view=bogus")).status, 400);
    assert.equal((await s.raw("GET", "/weather")).status, 400);
    const r = await s.raw("GET", "/weather?view=mine");
    // Never calls Google here: with no saved locations there is nothing to look up.
    if (r.status === 503) assert.match(JSON.stringify(r.body), /GOOGLE_MAPS_API_KEY/);
    else assert.deepEqual([r.status, r.body.points], [200, []]);
  });

  it("S12.4 floods need a known view, and say so when the Flood Forecasting API isn't enabled", async () => {
    const s = await register("f4", "BUYER");
    assert.equal((await s.raw("GET", "/floods?view=bogus")).status, 400);
    const r = await s.raw("GET", "/floods?view=mine");
    // The API is waitlist-only: without access the backend answers 503 with how to enable it.
    if (r.status === 503) assert.match(JSON.stringify(r.body), /GOOGLE_MAPS_API_KEY|Flood Forecasting API/);
    else {
      assert.equal(r.status, 200);
      assert.deepEqual(r.body.points, [], "no saved locations, no points");
      assert.ok(Array.isArray(r.body.alerts));
    }
  });

  it("S12.5 whole-country coverage is one point per district for weather and floods", async () => {
    const s = await register("c5", "SUPPLIER");
    const w = await s.raw("GET", "/weather?view=country");
    if (w.status === 503) assert.match(JSON.stringify(w.body), /GOOGLE_MAPS_API_KEY/);
    else {
      assert.equal(w.status, 200);
      assert.equal(w.body.points.length, 25);
      assert.ok(w.body.points.every((p: any) => p.key.startsWith("district:")));
    }
    const f = await s.raw("GET", "/floods?view=country");
    if (f.status === 503) assert.match(JSON.stringify(f.body), /GOOGLE_MAPS_API_KEY|Flood Forecasting API/);
    else {
      assert.equal(f.status, 200);
      assert.equal(f.body.points.length, 25);
    }
  });
});
