/**
 * Pure helpers for the Google Flood Forecasting API (https://developers.google.com/flood-forecasting): normalise flood
 * statuses, match map places to the nearest river gauge, and turn gauge forecasts into a per-day predicted severity.
 * No Nest or Prisma imports, so the unit tests can load this file on its own.
 */

export const FLOOD_SEVERITIES = ["EXTREME", "SEVERE", "ABOVE_NORMAL", "NO_FLOODING", "UNKNOWN"] as const;
export type FloodSeverity = (typeof FLOOD_SEVERITIES)[number];
export const FLOOD_TRENDS = ["RISE", "FALL", "NO_CHANGE"] as const;
export type FloodTrend = (typeof FLOOD_TRENDS)[number];

/** Severities that count as a warning, worst first. */
export const WARNING_SEVERITIES: readonly FloodSeverity[] = ["EXTREME", "SEVERE", "ABOVE_NORMAL"];
const RANK: Record<FloodSeverity, number> = { EXTREME: 4, SEVERE: 3, ABOVE_NORMAL: 2, NO_FLOODING: 1, UNKNOWN: 0 };
export const worse = (a: FloodSeverity, b: FloodSeverity): FloodSeverity => (RANK[b] > RANK[a] ? b : a);

/* Only the parts of Google's responses we read. */
interface GLatLng {
  latitude?: number;
  longitude?: number;
}
export interface GoogleFloodStatus {
  gaugeId?: string;
  gaugeLocation?: GLatLng;
  severity?: string;
  forecastTrend?: string;
  forecastChange?: { valueChange?: { lowerBound?: number; upperBound?: number } };
  forecastTimeRange?: { start?: string; end?: string };
  issuedTime?: string;
  qualityVerified?: boolean;
}
export interface GoogleGauge {
  gaugeId?: string;
  location?: GLatLng;
  siteName?: string;
  river?: string;
  hasModel?: boolean;
}
export interface GoogleForecastRange {
  value?: number;
  forecastStartTime?: string;
  forecastEndTime?: string;
}
export interface GoogleThresholds {
  warningLevel?: number;
  dangerLevel?: number;
  extremeDangerLevel?: number;
}

/** The latest flood status at one gauge, in our shape. */
export interface FloodStatus {
  gaugeId: string;
  latitude: number;
  longitude: number;
  severity: FloodSeverity;
  trend: FloodTrend | null;
  /** Expected change in water level over the forecast window, metres (water-level gauges only). */
  changeMinM: number | null;
  changeMaxM: number | null;
  forecastStart: string | null;
  forecastEnd: string | null;
  issuedAt: string | null;
  river: string | null;
  siteName: string | null;
}

const num = (n: unknown): number | null => (typeof n === "number" && Number.isFinite(n) ? n : null);
const round2 = (n: number | null) => (n === null ? null : Math.round(n * 100) / 100);

/** Null when the status has no gauge or position (nothing to put on the map). */
export function normaliseStatus(g: GoogleFloodStatus, gauge?: GoogleGauge): FloodStatus | null {
  const lat = num(g.gaugeLocation?.latitude ?? gauge?.location?.latitude);
  const lng = num(g.gaugeLocation?.longitude ?? gauge?.location?.longitude);
  if (!g.gaugeId || lat === null || lng === null) return null;
  const severity = (FLOOD_SEVERITIES as readonly string[]).includes(g.severity ?? "") ? (g.severity as FloodSeverity) : "UNKNOWN";
  const trend = (FLOOD_TRENDS as readonly string[]).includes(g.forecastTrend ?? "") ? (g.forecastTrend as FloodTrend) : null;
  return {
    gaugeId: g.gaugeId,
    latitude: lat,
    longitude: lng,
    severity,
    trend,
    changeMinM: round2(num(g.forecastChange?.valueChange?.lowerBound)),
    changeMaxM: round2(num(g.forecastChange?.valueChange?.upperBound)),
    forecastStart: g.forecastTimeRange?.start ?? null,
    forecastEnd: g.forecastTimeRange?.end ?? null,
    issuedAt: g.issuedTime ?? null,
    river: gauge?.river?.trim() || null,
    siteName: gauge?.siteName?.trim() || null,
  };
}

/** Great-circle distance in km. */
export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLng = (bLng - aLng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The closest status within `maxKm` of the point, with its distance (km, 1 decimal); null when none is that close. */
export function nearestStatus(
  lat: number,
  lng: number,
  statuses: FloodStatus[],
  maxKm: number,
): { status: FloodStatus; distanceKm: number } | null {
  let best: { status: FloodStatus; distanceKm: number } | null = null;
  for (const s of statuses) {
    const d = haversineKm(lat, lng, s.latitude, s.longitude);
    if (d <= maxKm && (!best || d < best.distanceKm)) best = { status: s, distanceKm: d };
  }
  return best && { ...best, distanceKm: Math.round(best.distanceKm * 10) / 10 };
}

/** The worst status within `maxKm` (nearest wins a tie), with its distance; for a district, where the worst nearby river matters. */
export function worstStatusWithin(
  lat: number,
  lng: number,
  statuses: FloodStatus[],
  maxKm: number,
): { status: FloodStatus; distanceKm: number } | null {
  let best: { status: FloodStatus; distanceKm: number } | null = null;
  for (const s of statuses) {
    const d = haversineKm(lat, lng, s.latitude, s.longitude);
    if (d > maxKm) continue;
    if (!best || RANK[s.severity] > RANK[best.status.severity] || (RANK[s.severity] === RANK[best.status.severity] && d < best.distanceKm)) {
      best = { status: s, distanceKm: d };
    }
  }
  return best && { ...best, distanceKm: Math.round(best.distanceKm * 10) / 10 };
}

/** YYYY-MM-DD of an instant in a time zone. */
export function localDate(iso: string, timeZone: string): string | null {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(t);
}

/** Severity of one forecast value against a gauge's thresholds; null when there are no usable thresholds. */
export function severityOf(value: number, t: GoogleThresholds | undefined): FloodSeverity | null {
  const warning = num(t?.warningLevel);
  const danger = num(t?.dangerLevel);
  const extreme = num(t?.extremeDangerLevel);
  if (warning === null && danger === null && extreme === null) return null;
  if (extreme !== null && value >= extreme) return "EXTREME";
  if (danger !== null && value >= danger) return "SEVERE";
  if (warning !== null && value >= warning) return "ABOVE_NORMAL";
  return "NO_FLOODING";
}

export interface FloodDay {
  date: string;
  severity: FloodSeverity;
}

/**
 * Predicted severity per local date: the worst level any forecast range reaches on that day (a range counts for every
 * date it spans). Empty without thresholds. Dates before `from` (YYYY-MM-DD) are dropped.
 */
export function predictDays(ranges: GoogleForecastRange[], thresholds: GoogleThresholds | undefined, timeZone: string, from?: string): FloodDay[] {
  const byDate = new Map<string, FloodSeverity>();
  for (const r of ranges) {
    const value = num(r.value);
    if (value === null || !r.forecastStartTime) continue;
    const severity = severityOf(value, thresholds);
    if (!severity) return [];
    const start = localDate(r.forecastStartTime, timeZone);
    const end = localDate(r.forecastEndTime ?? r.forecastStartTime, timeZone) ?? start;
    if (!start || !end) continue;
    for (let d = start; d <= end; d = nextDate(d)) {
      byDate.set(d, worse(byDate.get(d) ?? "NO_FLOODING", severity));
    }
  }
  return [...byDate.entries()]
    .filter(([d]) => !from || d >= from)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, severity]) => ({ date, severity }));
}

function nextDate(d: string): string {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + 1);
  return t.toISOString().slice(0, 10);
}
