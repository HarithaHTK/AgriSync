/**
 * S11 – Saved locations: a user saves several places, one is always the default, and nobody else can see or change them.
 * Uses freshly registered accounts so demo users are never modified.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Session } from "../support/api.ts";

const PW = "Location@12345";

async function register(prefix: string): Promise<Session> {
  const email = `${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}@test.com`;
  const s = new Session(email);
  await s.post("/auth/register", { firstName: "Lee", lastName: "Map", email, password: PW, confirmPassword: PW, accountType: "SUPPLIER" });
  return s;
}

const farm = {
  name: "Home farm",
  address: "Temple Rd, Dambulla 21100, Sri Lanka",
  addressLine1: "Temple Rd",
  city: "Dambulla",
  district: "Matale",
  province: "Central",
  latitude: 7.8731,
  longitude: 80.6511,
};
const shop = {
  name: "Shop",
  address: "Main St, Kandy, Sri Lanka",
  addressLine1: "Main St",
  addressLine2: "Kandy town",
  city: "Kandy",
  district: "Kandy",
  province: "Central",
  latitude: 7.2906,
  longitude: 80.6337,
  placeId: "ChIJ-test",
};

describe("S11 locations", () => {
  it("S11.1 the first location is the default; making another the default moves it", async () => {
    const s = await register("l1");
    const a = await s.post("/locations", farm);
    assert.equal(a.isDefault, true);
    const b = await s.post("/locations", { ...shop, isDefault: true });
    assert.equal(b.isDefault, true);
    const list = await s.get("/locations");
    assert.deepEqual(list.map((l: any) => [l.name, l.isDefault]), [["Shop", true], ["Home farm", false]]);
    await s.patch(`/locations/${a.id}`, { isDefault: true });
    assert.equal((await s.get("/locations"))[0].id, a.id);
  });

  it("S11.2 a location can be edited; the default can't be switched off directly", async () => {
    const s = await register("l2");
    const a = await s.post("/locations", farm);
    const u = await s.patch(`/locations/${a.id}`, { name: "  Upper farm ", latitude: 7.9, longitude: 80.7, isDefault: false });
    assert.equal(u.name, "Upper farm");
    assert.equal(u.latitude, 7.9);
    assert.equal(u.isDefault, true, "still the default: it's the only location");
  });

  it("S11.3 invalid input is rejected", async () => {
    const s = await register("l3");
    assert.equal((await s.raw("POST", "/locations", { ...farm, latitude: 200 })).status, 400);
    assert.equal((await s.raw("POST", "/locations", { ...farm, name: "  " })).status, 400);
    assert.equal((await s.raw("POST", "/locations", { ...farm, userId: "x" })).status, 400);
    assert.equal((await s.raw("POST", "/locations", { ...farm, country: "India" })).status, 400, "country can't be set");
    const { addressLine1: _, ...noLine1 } = farm;
    assert.equal((await s.raw("POST", "/locations", noLine1)).status, 400);
  });

  it("S11.7 the address parts round-trip with canonical names; country is Sri Lanka", async () => {
    const s = await register("l7");
    const a = await s.post("/locations", { ...shop, city: " kandy ", district: "KANDY", province: "central" });
    assert.deepEqual(
      [a.addressLine1, a.addressLine2, a.city, a.district, a.province, a.country],
      ["Main St", "Kandy town", "Kandy", "Kandy", "Central", "Sri Lanka"],
    );
    const u = await s.patch(`/locations/${a.id}`, { city: "Peradeniya", addressLine2: null });
    assert.equal(u.city, "Peradeniya");
    assert.equal(u.addressLine2, null);
  });

  it("S11.8 city, district and province must fit together", async () => {
    const s = await register("l8");
    const r1 = await s.raw("POST", "/locations", { ...farm, city: "Kandy" });
    assert.equal(r1.status, 400);
    assert.match(JSON.stringify(r1.body), /isn't a city in Matale district/);
    const r2 = await s.raw("POST", "/locations", { ...farm, district: "Galle", city: "Galle" });
    assert.equal(r2.status, 400);
    assert.match(JSON.stringify(r2.body), /Galle district is in Southern province/);
    assert.equal((await s.raw("POST", "/locations", { ...farm, province: "Atlantis" })).status, 400);
    const a = await s.post("/locations", farm);
    assert.equal((await s.raw("PATCH", `/locations/${a.id}`, { city: "Galle" })).status, 400, "checked against the stored district");
  });

  it("S11.9 pins outside Sri Lanka are rejected", async () => {
    const s = await register("l9");
    const r = await s.raw("POST", "/locations", { ...farm, latitude: 13.0827, longitude: 80.2707 }); // Chennai
    assert.equal(r.status, 400);
    assert.match(JSON.stringify(r.body), /Pick a place in Sri Lanka/);
  });

  it("S11.10 the regions list has every province and district", async () => {
    const s = await register("l10");
    const r = await s.get("/locations/regions");
    assert.equal(r.country, "Sri Lanka");
    assert.equal(r.provinces.length, 9);
    assert.equal(r.districts.length, 25);
    assert.ok(r.cities.length > 2000);
    assert.ok(r.cities.some((c: any) => c.name === "Dambulla"));
  });

  it("S11.4 other users can't see, edit or delete your locations", async () => {
    const [owner, other] = await Promise.all([register("l4a"), register("l4b")]);
    const a = await owner.post("/locations", farm);
    assert.deepEqual(await other.get("/locations"), []);
    assert.equal((await other.raw("PATCH", `/locations/${a.id}`, { name: "Mine" })).status, 404);
    assert.equal((await other.raw("DELETE", `/locations/${a.id}`)).status, 404);
    assert.equal((await owner.get("/locations"))[0].name, "Home farm");
  });

  it("S11.5 deleting the default promotes the oldest remaining location", async () => {
    const s = await register("l5");
    const a = await s.post("/locations", farm);
    const b = await s.post("/locations", shop);
    const c = await s.post("/locations", { ...shop, name: "Warehouse" });
    await s.del(`/locations/${a.id}`);
    const list = await s.get("/locations");
    assert.equal(list.length, 2);
    assert.equal(list.find((l: any) => l.isDefault).id, b.id);
    assert.ok(list.some((l: any) => l.id === c.id));
  });

  it("S11.6 concurrent saves still leave exactly one default", async () => {
    const s = await register("l6");
    await Promise.all([1, 2, 3, 4].map((n) => s.post("/locations", { ...farm, name: `Spot ${n}`, isDefault: true })));
    const list = await s.get("/locations");
    assert.equal(list.length, 4);
    assert.equal(list.filter((l: any) => l.isDefault).length, 1);
  });
});
