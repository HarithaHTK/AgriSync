/**
 * The places on the Insights → Weather map that weather and flood data are looked up for: one per ~1 km square for your
 * locations and your traders', one per district for the market. Pure (no Nest or Prisma), for the unit tests.
 */

/** A place on the Weather map we fetch weather / flood data for. Pins find theirs by `pointKey` of their own coordinates. */
export interface MapPlace {
  key: string;
  label: string;
  latitude: number;
  longitude: number;
}

/** About 1 km: pins this close share one forecast (and one cache entry). */
export const coarse = (n: number) => Math.round(n * 100) / 100;
export const pointKey = (lat: number, lng: number) => `${coarse(lat).toFixed(2)},${coarse(lng).toFixed(2)}`;

/** One place per ~1 km square, first label wins, at most `max`. */
export function placesByPosition(rows: { latitude: number; longitude: number; label: string }[], max: number): MapPlace[] {
  const by = new Map<string, MapPlace>();
  for (const r of rows) {
    const key = pointKey(r.latitude, r.longitude);
    if (!by.has(key)) by.set(key, { key, label: r.label, latitude: coarse(r.latitude), longitude: coarse(r.longitude) });
    if (by.size >= max) break;
  }
  return [...by.values()];
}

export const UNKNOWN_DISTRICT = "Unknown district";

/** One place per district, at the centroid of its locations (keyed "district:<name>"), largest districts first. */
export function placesByDistrict(rows: { latitude: number; longitude: number; district: string | null }[], max: number): MapPlace[] {
  const by = new Map<string, { n: number; lat: number; lng: number }>();
  for (const r of rows) {
    const name = r.district ?? UNKNOWN_DISTRICT;
    const d = by.get(name) ?? { n: 0, lat: 0, lng: 0 };
    d.n++;
    d.lat += r.latitude;
    d.lng += r.longitude;
    by.set(name, d);
  }
  return [...by.entries()]
    .sort(([a, x], [b, y]) => y.n - x.n || a.localeCompare(b))
    .slice(0, max)
    .map(([name, d]) => ({ key: `district:${name}`, label: name, latitude: coarse(d.lat / d.n), longitude: coarse(d.lng / d.n) }));
}
