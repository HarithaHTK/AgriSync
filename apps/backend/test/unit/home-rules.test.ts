import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { harvestsComingUp, weatherAlerts, within } from "../../dist/home/home-rules.js";
import { isDealOver } from "../../dist/offers/deal-over.js";

const TODAY = "2026-12-08";

describe("harvests coming up", () => {
  const crop = (harvestFrom: string, harvestUntil: string | null = null) => ({ harvestFrom, harvestUntil });

  it("takes crops due within 14 days, earliest first", () => {
    const r = harvestsComingUp([crop("2026-12-22"), crop("2026-12-23"), crop("2026-12-10")], TODAY);
    assert.deepEqual(r.map((h: any) => h.plan.harvestFrom), ["2026-12-10", "2026-12-22"]);
  });

  it("is overdue only once the whole harvest period has passed", () => {
    const r = harvestsComingUp([crop("2026-12-01"), crop("2026-12-02", "2026-12-08"), crop("2026-12-08")], TODAY);
    assert.deepEqual(r.map((h: any) => h.overdue), [true, false, false]);
  });
});

describe("weather alerts", () => {
  const flood = (label: string, now: string, days: [string, string][] = []) => ({
    label,
    status: { severity: now, river: "Kelani Ganga" },
    days: days.map(([date, severity]) => ({ date, severity })),
  });
  const rain = (label: string, ...days: [string, number | null][]) => ({ label, days: days.map(([date, rainMm]) => ({ date, rainMm })) });

  it("says nothing when there is nothing to warn about", () => {
    const calm = [flood("Farm", "NO_FLOODING", [["2026-12-09", "NO_FLOODING"]]), { label: "Shop", status: null, days: [] }];
    assert.deepEqual(weatherAlerts(calm as any, [rain("Farm", ["2026-12-08", 49.9], ["2026-12-09", null])], TODAY), []);
  });

  it("gives a flood now today's date and the worst severity expected", () => {
    const [a] = weatherAlerts([flood("Farm", "ABOVE_NORMAL", [["2026-12-10", "SEVERE"]])] as any, [], TODAY);
    assert.deepEqual(a, { kind: "FLOOD", place: "Farm", date: TODAY, severity: "SEVERE", river: "Kelani Ganga", rainMm: null });
  });

  it("dates a predicted flood by its first day, up to 7 days ahead", () => {
    const predicted = flood("Farm", "NO_FLOODING", [["2026-12-12", "SEVERE"], ["2026-12-11", "ABOVE_NORMAL"]]);
    const tooFar = flood("Shop", "NO_FLOODING", [["2026-12-15", "EXTREME"]]);
    const r = weatherAlerts([predicted, tooFar] as any, [], TODAY);
    assert.deepEqual(r.map((a: any) => [a.place, a.date, a.severity]), [["Farm", "2026-12-11", "SEVERE"]]);
  });

  it("warns once per place about heavy rain in the next 3 days, after floods, worst flood first", () => {
    const r = weatherAlerts(
      [flood("A", "ABOVE_NORMAL"), flood("B", "EXTREME")] as any,
      [rain("C", ["2026-12-10", 50], ["2026-12-09", 70]), rain("D", ["2026-12-11", 200])],
      TODAY,
    );
    assert.deepEqual(r.map((a: any) => [a.kind, a.place, a.rainMm]), [["FLOOD", "B", null], ["FLOOD", "A", null], ["HEAVY_RAIN", "C", 70]]);
  });
});

describe("within", () => {
  it("falls back when the value is late or fails", async () => {
    assert.equal(await within(50, Promise.resolve("ok"), "none"), "ok");
    assert.equal(await within(50, Promise.reject(new Error("down")), "none"), "none");
    assert.equal(await within(5, new Promise((r) => setTimeout(() => r("late"), 40)), "none"), "none");
  });
});

describe("whether a deal is over", () => {
  const open = { receivedAt: null, order: { status: "IN_PROGRESS" } };

  it("stays open until the goods arrive", () => {
    assert.equal(isDealOver({ ...open, purpose: "STOCK" }), false);
    assert.equal(isDealOver({ ...open, purpose: "DEMAND", supply: { status: "AGREED" } }), false);
    assert.equal(isDealOver({ ...open, purpose: "ORDER", piece: { status: "CONFIRMED" } }), false);
  });

  it("is over once received, delivered, cancelled or removed", () => {
    assert.equal(isDealOver({ ...open, purpose: "STOCK", receivedAt: new Date() }), true);
    assert.equal(isDealOver({ ...open, purpose: "STOCK", order: { status: "DELIVERED" } }), true);
    assert.equal(isDealOver({ ...open, purpose: "DEMAND", supply: { status: "CANCELLED" } }), true);
    assert.equal(isDealOver({ ...open, purpose: "DEMAND", supply: null }), true);
    assert.equal(isDealOver({ ...open, purpose: "ORDER", piece: { status: "RECEIVED" } }), true);
    assert.equal(isDealOver({ ...open, purpose: "ORDER", piece: null }), true);
  });
});
