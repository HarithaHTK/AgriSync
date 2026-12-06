/**
 * Pure helpers for the Google Weather API (https://developers.google.com/maps/documentation/weather): turn its responses
 * into our small shapes, and group map locations into the points we fetch weather for. No Nest or Prisma imports, so the
 * unit tests can load this file on its own.
 */

export interface WeatherNow {
  condition: string | null;
  description: string | null;
  /** Without extension: add ".svg", or "_dark.svg" on a dark background. */
  iconUri: string | null;
  isDaytime: boolean | null;
  temperature: number | null;
  feelsLike: number | null;
  humidity: number | null;
  rainChance: number | null;
  windKph: number | null;
  windDirection: string | null;
}

export interface WeatherDay {
  /** YYYY-MM-DD in the location's time zone. */
  date: string;
  condition: string | null;
  description: string | null;
  iconUri: string | null;
  maxTemp: number | null;
  minTemp: number | null;
  /** The higher of the daytime and night-time chances. */
  rainChance: number | null;
  /** Daytime plus night-time precipitation, in mm. */
  rainMm: number | null;
  humidity: number | null;
  windKph: number | null;
}

/* Only the parts of Google's responses we read. Everything is optional: missing fields become null. */
interface GCondition {
  iconBaseUri?: string;
  description?: { text?: string };
  type?: string;
}
interface GPrecipitation {
  probability?: { percent?: number };
  qpf?: { quantity?: number };
}
interface GWind {
  direction?: { cardinal?: string };
  speed?: { value?: number; unit?: string };
}
export interface GoogleCurrentConditions {
  isDaytime?: boolean;
  weatherCondition?: GCondition;
  temperature?: { degrees?: number };
  feelsLikeTemperature?: { degrees?: number };
  relativeHumidity?: number;
  precipitation?: GPrecipitation;
  wind?: GWind;
}
interface GDayPart {
  weatherCondition?: GCondition;
  relativeHumidity?: number;
  precipitation?: GPrecipitation;
  wind?: GWind;
}
export interface GoogleForecastDays {
  forecastDays?: {
    displayDate?: { year?: number; month?: number; day?: number };
    interval?: { startTime?: string };
    daytimeForecast?: GDayPart;
    nighttimeForecast?: GDayPart;
    maxTemperature?: { degrees?: number };
    minTemperature?: { degrees?: number };
  }[];
}

const num = (n: unknown): number | null => (typeof n === "number" && Number.isFinite(n) ? n : null);
const round1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);
const maxOf = (...xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? Math.max(...v) : null;
};

/** Wind speed in km/h (the metric API answers in km/h; convert just in case it says mph). */
function windKph(w: GWind | undefined): number | null {
  const v = num(w?.speed?.value);
  if (v === null) return null;
  return round1(w?.speed?.unit === "MILES_PER_HOUR" ? v * 1.609344 : v);
}

export function normaliseNow(g: GoogleCurrentConditions): WeatherNow {
  return {
    condition: g.weatherCondition?.type ?? null,
    description: g.weatherCondition?.description?.text ?? null,
    iconUri: g.weatherCondition?.iconBaseUri ?? null,
    isDaytime: typeof g.isDaytime === "boolean" ? g.isDaytime : null,
    temperature: round1(num(g.temperature?.degrees)),
    feelsLike: round1(num(g.feelsLikeTemperature?.degrees)),
    humidity: num(g.relativeHumidity),
    rainChance: num(g.precipitation?.probability?.percent),
    windKph: windKph(g.wind),
    windDirection: g.wind?.direction?.cardinal ?? null,
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

export function normaliseDays(g: GoogleForecastDays): WeatherDay[] {
  const days: WeatherDay[] = [];
  for (const d of g.forecastDays ?? []) {
    const dd = d.displayDate;
    const date =
      dd?.year && dd.month && dd.day ? `${dd.year}-${pad(dd.month)}-${pad(dd.day)}` : (d.interval?.startTime?.slice(0, 10) ?? null);
    if (!date) continue;
    const day = d.daytimeForecast;
    const night = d.nighttimeForecast;
    const dayRain = num(day?.precipitation?.qpf?.quantity);
    const nightRain = num(night?.precipitation?.qpf?.quantity);
    days.push({
      date,
      condition: day?.weatherCondition?.type ?? night?.weatherCondition?.type ?? null,
      description: day?.weatherCondition?.description?.text ?? night?.weatherCondition?.description?.text ?? null,
      iconUri: day?.weatherCondition?.iconBaseUri ?? night?.weatherCondition?.iconBaseUri ?? null,
      maxTemp: round1(num(d.maxTemperature?.degrees)),
      minTemp: round1(num(d.minTemperature?.degrees)),
      rainChance: maxOf(num(day?.precipitation?.probability?.percent), num(night?.precipitation?.probability?.percent)),
      rainMm: dayRain === null && nightRain === null ? null : round1((dayRain ?? 0) + (nightRain ?? 0)),
      humidity: num(day?.relativeHumidity) ?? num(night?.relativeHumidity),
      windKph: maxOf(windKph(day?.wind), windKph(night?.wind)),
    });
  }
  return days;
}

/** A place we fetch weather for. Pins find theirs by `pointKey` of their own coordinates. */
export interface WeatherPlace {
  key: string;
  label: string;
  latitude: number;
  longitude: number;
}

/** About 1 km: pins this close share one forecast (and one cache entry). */
export const coarse = (n: number) => Math.round(n * 100) / 100;
export const pointKey = (lat: number, lng: number) => `${coarse(lat).toFixed(2)},${coarse(lng).toFixed(2)}`;

/** One place per ~1 km square, first label wins, at most `max`. */
export function placesByPosition(rows: { latitude: number; longitude: number; label: string }[], max: number): WeatherPlace[] {
  const by = new Map<string, WeatherPlace>();
  for (const r of rows) {
    const key = pointKey(r.latitude, r.longitude);
    if (!by.has(key)) by.set(key, { key, label: r.label, latitude: coarse(r.latitude), longitude: coarse(r.longitude) });
    if (by.size >= max) break;
  }
  return [...by.values()];
}

export const UNKNOWN_DISTRICT = "Unknown district";

/** One place per district, at the centroid of its locations (keyed "district:<name>"), largest districts first. */
export function placesByDistrict(rows: { latitude: number; longitude: number; district: string | null }[], max: number): WeatherPlace[] {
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
