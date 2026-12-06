/**
 * Pure helpers for the Google Weather API (https://developers.google.com/maps/documentation/weather): turn its responses
 * into our small shapes. No Nest or Prisma imports, so the unit tests can load this file on its own.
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
