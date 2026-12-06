/** Unit tests for turning Google Weather API responses into our shapes, and for grouping map points (run after `nest build`). */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { districtCentroids, placesByDistrict, placesByPosition, pointKey } from "../../dist/common/map-places.js";
import { SRI_LANKA_BOUNDS, SRI_LANKA_REGIONS } from "../../dist/locations/regions.js";
import { normaliseDays, normaliseNow } from "../../dist/weather/normalise.js";

describe("weather normalise", () => {
  it("current conditions keep only what the map shows", () => {
    const now = normaliseNow({
      isDaytime: true,
      weatherCondition: { iconBaseUri: "https://maps.gstatic.com/weather/v1/partly_cloudy", description: { text: "Partly cloudy" }, type: "PARTLY_CLOUDY" },
      temperature: { degrees: 29.44 },
      feelsLikeTemperature: { degrees: 33.06 },
      relativeHumidity: 78,
      precipitation: { probability: { percent: 40 } },
      wind: { direction: { cardinal: "SOUTH_WEST" }, speed: { value: 14, unit: "KILOMETERS_PER_HOUR" } },
    });
    assert.deepEqual(now, {
      condition: "PARTLY_CLOUDY",
      description: "Partly cloudy",
      iconUri: "https://maps.gstatic.com/weather/v1/partly_cloudy",
      isDaytime: true,
      temperature: 29.4,
      feelsLike: 33.1,
      humidity: 78,
      rainChance: 40,
      windKph: 14,
      windDirection: "SOUTH_WEST",
    });
  });

  it("missing fields become null", () => {
    const now = normaliseNow({});
    assert.ok(Object.values(now).every((v) => v === null));
  });

  it("a forecast day takes the daytime look, the higher rain chance and the total rain", () => {
    const [d] = normaliseDays({
      forecastDays: [
        {
          displayDate: { year: 2026, month: 12, day: 7 },
          maxTemperature: { degrees: 31.2 },
          minTemperature: { degrees: 23.8 },
          daytimeForecast: {
            weatherCondition: { iconBaseUri: "https://maps.gstatic.com/weather/v1/showers", description: { text: "Showers" }, type: "SHOWERS" },
            relativeHumidity: 70,
            precipitation: { probability: { percent: 35 }, qpf: { quantity: 2.4 } },
            wind: { speed: { value: 10, unit: "KILOMETERS_PER_HOUR" } },
          },
          nighttimeForecast: {
            weatherCondition: { type: "THUNDERSTORM" },
            precipitation: { probability: { percent: 80 }, qpf: { quantity: 6.15 } },
            wind: { speed: { value: 10, unit: "MILES_PER_HOUR" } },
          },
        },
      ],
    });
    assert.equal(d.date, "2026-12-07");
    assert.equal(d.condition, "SHOWERS");
    assert.equal(d.iconUri, "https://maps.gstatic.com/weather/v1/showers");
    assert.deepEqual([d.maxTemp, d.minTemp], [31.2, 23.8]);
    assert.equal(d.rainChance, 80);
    assert.equal(d.rainMm, 8.6);
    assert.equal(d.humidity, 70);
    assert.equal(d.windKph, 16.1, "mph converted to km/h, the higher of day and night");
  });

  it("a day without displayDate falls back to the interval start; one with neither is skipped", () => {
    const days = normaliseDays({ forecastDays: [{ interval: { startTime: "2026-12-08T01:30:00Z" } }, {}] });
    assert.equal(days.length, 1);
    assert.equal(days[0].date, "2026-12-08");
    assert.equal(days[0].rainMm, null);
  });
});

describe("weather places", () => {
  it("places within ~1 km share one point, keyed by rounded coordinates", () => {
    const places = placesByPosition(
      [
        { latitude: 7.8731, longitude: 80.6511, label: "Farm" },
        { latitude: 7.8749, longitude: 80.6488, label: "Shed" },
        { latitude: 6.9271, longitude: 79.8612, label: "Shop" },
      ],
      10,
    );
    assert.deepEqual(places.map((p) => [p.key, p.label]), [["7.87,80.65", "Farm"], ["6.93,79.86", "Shop"]]);
    assert.equal(pointKey(7.8749, 80.6488), "7.87,80.65");
    assert.equal(placesByPosition([{ latitude: 7, longitude: 80, label: "a" }, { latitude: 8, longitude: 81, label: "b" }], 1).length, 1);
  });

  it("market points are one per district at the centroid, busiest first", () => {
    const places = placesByDistrict(
      [
        { latitude: 6.9, longitude: 79.9, district: "Colombo" },
        { latitude: 6.8, longitude: 80.0, district: "Colombo" },
        { latitude: 7.29, longitude: 80.63, district: "Kandy" },
        { latitude: 8.0, longitude: 80.0, district: null },
      ],
      10,
    );
    assert.deepEqual(places[0], { key: "district:Colombo", label: "Colombo", latitude: 6.85, longitude: 79.95 });
    assert.deepEqual(places.slice(1).map((p) => p.key), ["district:Kandy", "district:Unknown district"]);
  });

  it("whole-country coverage is one point per district, at the centre of its cities", () => {
    const places = districtCentroids(
      [
        { id: 2, name: "Kandy" },
        { id: 1, name: "Colombo" },
        { id: 3, name: "Nowhere" },
      ],
      [
        { districtId: 1, lat: 6.9, lng: 79.8 },
        { districtId: 1, lat: 6.8, lng: 80.0 },
        { districtId: 2, lat: 7.29, lng: 80.63 },
        { districtId: 2, lat: null, lng: null },
      ],
    );
    assert.deepEqual(places, [
      { key: "district:Colombo", label: "Colombo", latitude: 6.85, longitude: 79.9 },
      { key: "district:Kandy", label: "Kandy", latitude: 7.29, longitude: 80.63 },
    ]);
    const all = districtCentroids(SRI_LANKA_REGIONS.districts, SRI_LANKA_REGIONS.cities);
    assert.equal(all.length, 25);
    for (const p of all) {
      assert.ok(p.latitude >= SRI_LANKA_BOUNDS.minLat && p.latitude <= SRI_LANKA_BOUNDS.maxLat, `${p.label} latitude`);
      assert.ok(p.longitude >= SRI_LANKA_BOUNDS.minLng && p.longitude <= SRI_LANKA_BOUNDS.maxLng, `${p.label} longitude`);
    }
  });
});
