/**
 * S24 – The top bar's weather summary: current weather where you are (when lat/lng are sent) and at each saved
 * location, default first. Skips the weather checks when GOOGLE_MAPS_API_KEY isn't set (503).
 */
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { Session, uniqEmail } from "../support/api.ts";

const PW = "Weather@12345";
let s: Session;

before(async () => {
  const email = uniqEmail("wx");
  s = new Session(email);
  await s.post("/auth/register", { firstName: "Wendy", lastName: "Weather", email, password: PW, confirmPassword: PW, accountType: "BUYER" });
});

describe("S24 weather summary", () => {
  it("S24.1 rejects positions out of range", async () => {
    assert.equal((await s.raw("GET", "/weather/summary?lat=200&lng=1")).status, 400);
    assert.equal((await s.raw("GET", "/weather/summary?lat=7&lng=-500")).status, 400);
  });

  it("S24.2 lists where you are and each saved location, default first", async (t) => {
    const empty = await s.raw("GET", "/weather/summary");
    if (empty.status === 503) return t.skip("GOOGLE_MAPS_API_KEY isn't set");
    assert.equal(empty.status, 200);
    assert.equal(empty.body.current, null, "no position sent");
    assert.deepEqual(empty.body.locations, []);

    const farm = { name: "Home farm", address: "Temple Rd, Dambulla, Sri Lanka", addressLine1: "Temple Rd", city: "Dambulla", district: "Matale", province: "Central", latitude: 7.8731, longitude: 80.6511 };
    await s.post("/locations", farm);
    const shop = await s.post("/locations", { ...farm, name: "Shop", address: "Main St, Kandy, Sri Lanka", addressLine1: "Main St", city: "Kandy", district: "Kandy", latitude: 7.2906, longitude: 80.6337, isDefault: true });

    const r = await s.get("/weather/summary?lat=6.93&lng=79.86");
    assert.equal(r.current.name, "Current location");
    assert.equal(r.current.id, null);
    assert.equal(r.locations.length, 2);
    assert.equal(r.locations[0].id, shop.id, "default first");
    assert.equal(r.locations[0].isDefault, true);
    assert.ok(r.locations.every((l: any) => "now" in l));
  });
});
