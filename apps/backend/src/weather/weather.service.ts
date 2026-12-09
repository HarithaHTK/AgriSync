import { BadGatewayException, Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { AppConfig } from "../config/configuration.js";
import type { User } from "../generated/prisma/client.js";
import { LocationsService } from "../locations/locations.service.js";
import type { WeatherPointDto, WeatherResponseDto, WeatherSpotDto, WeatherSummaryDto, WeatherView } from "./dto/weather.dto.js";
import type { MapPlace } from "../common/map-places.js";
import { placesForView } from "../common/map-views.js";
import {
  normaliseDays,
  normaliseNow,
  type GoogleCurrentConditions,
  type GoogleForecastDays,
  type WeatherDay,
  type WeatherNow,
} from "./normalise.js";

/** Google's daily forecast goes 10 days ahead. */
export const FORECAST_DAYS = 10;
const CACHE_MS = 30 * 60 * 1000;
const TIMEOUT_MS = 8000;
const PARALLEL = 5;

class GoogleError extends Error {
  constructor(readonly status: number) {
    super(`Weather API ${status}`);
  }
}

type Forecast = { now: WeatherNow; days: WeatherDay[] };

/**
 * Weather for the places on the Insights → Weather map, from the Google Weather API. Places come from the caller's own
 * view (never from the client), forecasts are cached per ~1 km square for 30 minutes, and the Maps API key is used from here.
 */
@Injectable()
export class WeatherService {
  private readonly logger = new Logger(WeatherService.name);
  private readonly cache = new Map<string, { at: number; value: Promise<Forecast> }>();

  constructor(
    private readonly locations: LocationsService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  async forView(user: User, view: WeatherView): Promise<WeatherResponseDto> {
    const { apiKey } = this.config.get("weather", { infer: true });
    if (!apiKey) throw new ServiceUnavailableException("Weather isn't set up: add GOOGLE_MAPS_API_KEY to the .env file.");

    const places = await placesForView(this.locations, user, view);
    const points: WeatherPointDto[] = [];
    let failed = 0;
    let refused = false;
    for (let i = 0; i < places.length; i += PARALLEL) {
      const batch = await Promise.all(
        places.slice(i, i + PARALLEL).map(async (p) => {
          try {
            return { ...p, ...(await this.forecast(p)) };
          } catch (e) {
            failed++;
            if (e instanceof GoogleError && (e.status === 401 || e.status === 403)) refused = true;
            return { ...p, now: null, days: [] };
          }
        }),
      );
      points.push(...batch);
    }
    if (places.length && failed === places.length) {
      throw new BadGatewayException(
        refused
          ? "Google refused the weather request: enable the Weather API for GOOGLE_MAPS_API_KEY (and allow it in the key's API restrictions)."
          : "Couldn't get the weather from Google. Try again later.",
      );
    }
    return { fetchedAt: new Date().toISOString(), points };
  }

  /**
   * Current weather for the top bar: where the user is now (when lat/lng are given) and each saved location, default
   * first. Uses the same per-place cache as the map; a place Google can't answer for gets `now: null`.
   */
  async summary(user: User, lat?: number, lng?: number): Promise<WeatherSummaryDto> {
    const { apiKey } = this.config.get("weather", { infer: true });
    if (!apiKey) throw new ServiceUnavailableException("Weather isn't set up: add GOOGLE_MAPS_API_KEY to the .env file.");
    const nowAt = async (latitude: number, longitude: number, label: string) => {
      try {
        return (await this.forecast({ key: `${latitude},${longitude}`, label, latitude, longitude })).now;
      } catch {
        return null;
      }
    };
    const saved = await this.locations.list(user);
    const spots: WeatherSpotDto[] = [];
    for (let i = 0; i < saved.length; i += PARALLEL) {
      spots.push(
        ...(await Promise.all(
          saved.slice(i, i + PARALLEL).map(async (l) => ({
            id: l.id,
            name: l.name,
            isDefault: l.isDefault,
            latitude: l.latitude,
            longitude: l.longitude,
            now: await nowAt(l.latitude, l.longitude, l.name),
          })),
        )),
      );
    }
    const here = lat !== undefined && lng !== undefined;
    return {
      fetchedAt: new Date().toISOString(),
      current: here ? { id: null, name: "Current location", isDefault: false, latitude: lat, longitude: lng, now: await nowAt(lat, lng, "Current location") } : null,
      locations: spots,
    };
  }

  /** Cached per place key; a failed lookup is dropped from the cache so the next request retries. */
  private forecast(p: MapPlace): Promise<Forecast> {
    const cacheKey = `${p.latitude.toFixed(2)},${p.longitude.toFixed(2)}`;
    const hit = this.cache.get(cacheKey);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
    const value = Promise.all([
      this.call<GoogleCurrentConditions>("currentConditions:lookup", p),
      this.call<GoogleForecastDays>("forecast/days:lookup", p, { days: String(FORECAST_DAYS), pageSize: String(FORECAST_DAYS) }),
    ]).then(([now, days]) => ({ now: normaliseNow(now), days: normaliseDays(days) }));
    value.catch(() => this.cache.delete(cacheKey));
    this.cache.set(cacheKey, { at: Date.now(), value });
    if (this.cache.size > 2000) this.prune();
    return value;
  }

  private async call<T>(path: string, p: MapPlace, extra: Record<string, string> = {}): Promise<T> {
    const { apiKey, baseUrl } = this.config.get("weather", { infer: true });
    const portalUrl = this.config.get("portalUrl", { infer: true });
    const qs = new URLSearchParams({
      key: apiKey!,
      "location.latitude": String(p.latitude),
      "location.longitude": String(p.longitude),
      unitsSystem: "METRIC",
      ...extra,
    });
    // The maps key is a browser key restricted by HTTP referrer, so say we're calling on the portal's behalf.
    const res = await fetch(`${baseUrl}/${path}?${qs}`, {
      headers: { Referer: `${portalUrl.replace(/\/$/, "")}/` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      // Log Google's status and message, never the URL (it carries the key).
      const body = await res.text().catch(() => "");
      this.logger.warn(`Weather API ${path} → ${res.status} at ${p.latitude},${p.longitude}: ${body.slice(0, 300)}`);
      throw new GoogleError(res.status);
    }
    return (await res.json()) as T;
  }

  private prune() {
    const now = Date.now();
    for (const [k, v] of this.cache) if (now - v.at >= CACHE_MS) this.cache.delete(k);
  }
}
