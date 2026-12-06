/** Unit tests for the Google Flood Forecasting helpers (run after `nest build`). Fixtures follow the documented shapes. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { haversineKm, localDate, nearestStatus, normaliseStatus, predictDays, severityOf, worstStatusWithin } from "../../dist/floods/normalise.js";

const status = (gaugeId: string, latitude: number, longitude: number, severity = "SEVERE") =>
  normaliseStatus({ gaugeId, gaugeLocation: { latitude, longitude }, severity })!;

describe("flood status", () => {
  it("keeps what the map needs, with the gauge's river and site", () => {
    const s = normaliseStatus(
      {
        gaugeId: "subhybas_123",
        gaugeLocation: { latitude: 6.9719, longitude: 79.8789 },
        severity: "EXTREME",
        forecastTrend: "RISE",
        forecastChange: { valueChange: { lowerBound: 0.123, upperBound: 0.456 } },
        forecastTimeRange: { start: "2026-12-06T00:00:00Z", end: "2026-12-13T00:00:00Z" },
        issuedTime: "2026-12-06T03:00:00Z",
      },
      { gaugeId: "subhybas_123", river: " Kelani Ganga ", siteName: "Nagalagam Street" },
    );
    assert.deepEqual(s, {
      gaugeId: "subhybas_123",
      latitude: 6.9719,
      longitude: 79.8789,
      severity: "EXTREME",
      trend: "RISE",
      changeMinM: 0.12,
      changeMaxM: 0.46,
      forecastStart: "2026-12-06T00:00:00Z",
      forecastEnd: "2026-12-13T00:00:00Z",
      issuedAt: "2026-12-06T03:00:00Z",
      river: "Kelani Ganga",
      siteName: "Nagalagam Street",
    });
  });

  it("unknown values become UNKNOWN / null; a status without a position is dropped", () => {
    const s = normaliseStatus({ gaugeId: "g", gaugeLocation: { latitude: 7, longitude: 80 }, severity: "SEVERITY_UNSPECIFIED", forecastTrend: "FORECAST_TREND_UNSPECIFIED" })!;
    assert.equal(s.severity, "UNKNOWN");
    assert.equal(s.trend, null);
    assert.equal(normaliseStatus({ gaugeId: "g" }), null);
    assert.equal(normaliseStatus({ gaugeLocation: { latitude: 7, longitude: 80 } }), null);
  });
});

describe("nearest gauge", () => {
  it("haversine is right for a known distance (Colombo to Kandy ≈ 94 km)", () => {
    const d = haversineKm(6.9271, 79.8612, 7.2906, 80.6337);
    assert.ok(d > 90 && d < 98, `got ${d}`);
  });

  it("picks the closest gauge within the radius, else none", () => {
    const gauges = [status("far", 7.29, 80.63), status("near", 6.95, 79.88), status("nearer", 6.93, 79.87)];
    const n = nearestStatus(6.9271, 79.8612, gauges, 25)!;
    assert.equal(n.status.gaugeId, "nearer");
    assert.ok(n.distanceKm < 2);
    assert.equal(nearestStatus(8.5, 81.2, gauges, 25), null);
  });
});

describe("worst gauge for a district", () => {
  it("prefers a worse gauge farther away, nearest wins a tie, ignores gauges outside the radius", () => {
    const gauges = [
      status("near-amber", 6.93, 79.87, "ABOVE_NORMAL"),
      status("far-severe", 7.05, 79.95, "SEVERE"),
      status("farther-severe", 7.1, 80.0, "SEVERE"),
      status("outside-extreme", 7.6, 80.6, "EXTREME"),
    ];
    const w = worstStatusWithin(6.9271, 79.8612, gauges, 30)!;
    assert.equal(w.status.gaugeId, "far-severe");
    assert.ok(w.distanceKm > 10 && w.distanceKm < 30);
    assert.equal(worstStatusWithin(9.6, 80.0, gauges, 30), null);
  });
});

describe("flood prediction", () => {
  const thresholds = { warningLevel: 2, dangerLevel: 3, extremeDangerLevel: 4 };

  it("maps values onto the thresholds", () => {
    assert.equal(severityOf(1.9, thresholds), "NO_FLOODING");
    assert.equal(severityOf(2, thresholds), "ABOVE_NORMAL");
    assert.equal(severityOf(3.5, thresholds), "SEVERE");
    assert.equal(severityOf(4.1, thresholds), "EXTREME");
    assert.equal(severityOf(9, { warningLevel: 2, dangerLevel: 3 }), "SEVERE", "no extreme level");
    assert.equal(severityOf(9, {}), null);
  });

  it("takes the worst level per Colombo date, ranges count for every date they span", () => {
    const days = predictDays(
      [
        { value: 1.5, forecastStartTime: "2026-12-06T20:00:00Z", forecastEndTime: "2026-12-06T20:00:00Z" }, // 7 Dec 01:30 in Colombo
        { value: 3.2, forecastStartTime: "2026-12-07T06:00:00Z", forecastEndTime: "2026-12-07T06:00:00Z" },
        { value: 2.4, forecastStartTime: "2026-12-08T00:00:00Z", forecastEndTime: "2026-12-09T12:00:00Z" },
      ],
      thresholds,
      "Asia/Colombo",
    );
    assert.deepEqual(days, [
      { date: "2026-12-07", severity: "SEVERE" },
      { date: "2026-12-08", severity: "ABOVE_NORMAL" },
      { date: "2026-12-09", severity: "ABOVE_NORMAL" },
    ]);
  });

  it("is empty without thresholds, and drops days before `from`", () => {
    assert.deepEqual(predictDays([{ value: 5, forecastStartTime: "2026-12-07T06:00:00Z" }], undefined, "Asia/Colombo"), []);
    const days = predictDays(
      [
        { value: 5, forecastStartTime: "2026-12-05T06:00:00Z" },
        { value: 1, forecastStartTime: "2026-12-07T06:00:00Z" },
      ],
      thresholds,
      "Asia/Colombo",
      "2026-12-06",
    );
    assert.deepEqual(days, [{ date: "2026-12-07", severity: "NO_FLOODING" }]);
    assert.equal(localDate("2026-12-06T19:00:00Z", "Asia/Colombo"), "2026-12-07");
  });
});
