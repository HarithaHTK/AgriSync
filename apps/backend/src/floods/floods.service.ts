import { BadGatewayException, Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { placesForView, type MapView } from "../common/map-views.js";
import type { AppConfig } from "../config/configuration.js";
import type { User } from "../generated/prisma/client.js";
import { LocationsService } from "../locations/locations.service.js";
import type { FloodAlertDto, FloodPointDto, FloodResponseDto } from "./dto/flood.dto.js";
import {
  localDate,
  nearestStatus,
  worstStatusWithin,
  normaliseStatus,
  predictDays,
  WARNING_SEVERITIES,
  type FloodDay,
  type FloodStatus,
  type GoogleFloodStatus,
  type GoogleForecastRange,
  type GoogleGauge,
  type GoogleThresholds,
} from "./normalise.js";

const REGION = "LK";
const TIME_ZONE = "Asia/Colombo";
/** A place uses the nearest forecast gauge this close. */
const MAX_GAUGE_KM = 25;
/** A whole district (country coverage) shows the worst gauge this close to its centre. */
const MAX_DISTRICT_GAUGE_KM = 30;
const STATUS_TTL = 30 * 60 * 1000;
/** Google asks not to keep gauge metadata for more than a day. */
const GAUGES_TTL = 12 * 60 * 60 * 1000;
const TIMEOUT_MS = 10000;
const MAX_FORECAST_GAUGES = 500;

export const FLOODS_NOT_ENABLED =
  "Flood forecasts aren't enabled for this Google Cloud project yet: join the Flood Forecasting API waitlist " +
  "(developers.google.com/flood-forecasting), then enable the API for GOOGLE_MAPS_API_KEY.";

class GoogleError extends Error {
  constructor(readonly status: number) {
    super(`Flood API ${status}`);
  }
}

type Cached<T> = { at: number; value: Promise<T> };

/**
 * Flood warnings and predictions for the Insights → Weather map, from the Google Flood Forecasting API (Flood Hub).
 * One Sri Lanka snapshot (latest statuses, gauges) is shared by everyone and cached; each place uses its nearest gauge.
 */
@Injectable()
export class FloodsService {
  private readonly logger = new Logger(FloodsService.name);
  private statuses: Cached<FloodStatus[]> | null = null;
  private gauges: Cached<Map<string, GoogleGauge>> | null = null;
  private readonly predictions = new Map<string, Cached<FloodDay[]>>();

  constructor(
    private readonly locations: LocationsService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  async forView(user: User, view: MapView): Promise<FloodResponseDto> {
    if (!this.config.get("floods", { infer: true }).apiKey) {
      throw new ServiceUnavailableException("Floods aren't set up: add GOOGLE_MAPS_API_KEY to the .env file.");
    }
    let statuses: FloodStatus[];
    try {
      statuses = await this.latestStatuses();
    } catch (e) {
      if (e instanceof GoogleError && (e.status === 401 || e.status === 403)) throw new ServiceUnavailableException(FLOODS_NOT_ENABLED);
      throw new BadGatewayException("Couldn't get flood forecasts from Google. Try again later.");
    }

    const places = await placesForView(this.locations, user, view);
    const match = (lat: number, lng: number) =>
      view === "country" ? worstStatusWithin(lat, lng, statuses, MAX_DISTRICT_GAUGE_KM) : nearestStatus(lat, lng, statuses, MAX_GAUGE_KM);
    const matched = places.map((p) => ({ place: p, near: match(p.latitude, p.longitude) }));
    const predictions = await this.predictionsFor([...new Set(matched.flatMap((m) => (m.near ? [m.near.status.gaugeId] : [])))]);

    const points: FloodPointDto[] = matched.map(({ place, near }) => ({
      ...place,
      status: near ? { ...pickStatus(near.status), distanceKm: near.distanceKm } : null,
      days: near ? (predictions.get(near.status.gaugeId) ?? []) : [],
    }));
    const alerts: FloodAlertDto[] = statuses
      .filter((s) => WARNING_SEVERITIES.includes(s.severity))
      .sort((a, b) => WARNING_SEVERITIES.indexOf(a.severity) - WARNING_SEVERITIES.indexOf(b.severity))
      .map((s) => ({
        gaugeId: s.gaugeId,
        latitude: s.latitude,
        longitude: s.longitude,
        severity: s.severity,
        trend: s.trend,
        river: s.river,
        siteName: s.siteName,
        forecastEnd: s.forecastEnd,
      }));
    return { fetchedAt: new Date().toISOString(), points, alerts };
  }

  /** Latest status of every Sri Lankan gauge, with river and site names; cached for everyone. */
  private latestStatuses(): Promise<FloodStatus[]> {
    if (this.statuses && Date.now() - this.statuses.at < STATUS_TTL) return this.statuses.value;
    const value = Promise.all([
      this.call<{ floodStatuses?: GoogleFloodStatus[] }>("POST", "floodStatus:searchLatestFloodStatusByArea", { regionCode: REGION, pageSize: 20000 }),
      this.gaugeIndex().catch(() => new Map<string, GoogleGauge>()), // names are nice to have
    ]).then(([r, gauges]) =>
      (r.floodStatuses ?? []).flatMap((s) => normaliseStatus(s, s.gaugeId ? gauges.get(s.gaugeId) : undefined) ?? []),
    );
    this.statuses = { at: Date.now(), value };
    value.catch(() => (this.statuses = null));
    return value;
  }

  private gaugeIndex(): Promise<Map<string, GoogleGauge>> {
    if (this.gauges && Date.now() - this.gauges.at < GAUGES_TTL) return this.gauges.value;
    const value = this.call<{ gauges?: GoogleGauge[] }>("POST", "gauges:searchGaugesByArea", { regionCode: REGION, pageSize: 50000 }).then(
      (r) => new Map((r.gauges ?? []).flatMap((g) => (g.gaugeId ? [[g.gaugeId, g] as const] : []))),
    );
    this.gauges = { at: Date.now(), value };
    value.catch(() => (this.gauges = null));
    return value;
  }

  /**
   * Per-day predicted severity for each gauge, from its latest forecast and its model's thresholds. Best effort: a gauge
   * whose forecast or thresholds can't be read just has no days.
   */
  private async predictionsFor(gaugeIds: string[]): Promise<Map<string, FloodDay[]>> {
    const out = new Map<string, FloodDay[]>();
    const missing: string[] = [];
    for (const id of gaugeIds) {
      const hit = this.predictions.get(id);
      if (hit && Date.now() - hit.at < STATUS_TTL) out.set(id, await hit.value.catch(() => []));
      else missing.push(id);
    }
    const ids = missing.slice(0, MAX_FORECAST_GAUGES);
    if (!ids.length) return out;
    const batch = this.fetchPredictions(ids);
    for (const id of ids) {
      const value = batch.then((m) => m.get(id) ?? []);
      this.predictions.set(id, { at: Date.now(), value });
    }
    const result = await batch.catch(() => {
      ids.forEach((id) => this.predictions.delete(id));
      return new Map<string, FloodDay[]>();
    });
    for (const id of ids) out.set(id, result.get(id) ?? []);
    return out;
  }

  private async fetchPredictions(ids: string[]): Promise<Map<string, FloodDay[]>> {
    const forecastQs = new URLSearchParams();
    ids.forEach((id) => forecastQs.append("gaugeIds", id));
    const modelQs = new URLSearchParams();
    ids.forEach((id) => modelQs.append("names", `gaugeModels/${id}`));
    const [forecasts, models] = await Promise.all([
      this.call<{ forecasts?: Record<string, { forecasts?: { issuedTime?: string; forecastRanges?: GoogleForecastRange[] }[] }> }>(
        "GET",
        `gauges:queryGaugeForecasts?${forecastQs}`,
      ),
      this.call<{ gaugeModels?: { gaugeId?: string; thresholds?: GoogleThresholds }[] }>("GET", `gaugeModels:batchGet?${modelQs}`),
    ]);
    const thresholds = new Map((models.gaugeModels ?? []).flatMap((m) => (m.gaugeId ? [[m.gaugeId, m.thresholds] as const] : [])));
    const today = localDate(new Date().toISOString(), TIME_ZONE) ?? undefined;
    const out = new Map<string, FloodDay[]>();
    for (const id of ids) {
      // The most recently issued forecast for the gauge.
      const latest = (forecasts.forecasts?.[id]?.forecasts ?? []).sort((a, b) => (b.issuedTime ?? "").localeCompare(a.issuedTime ?? ""))[0];
      out.set(id, latest ? predictDays(latest.forecastRanges ?? [], thresholds.get(id), TIME_ZONE, today) : []);
    }
    return out;
  }

  private async call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    const { apiKey, baseUrl } = this.config.get("floods", { infer: true });
    const portalUrl = this.config.get("portalUrl", { infer: true });
    const url = `${baseUrl}/${path}${path.includes("?") ? "&" : "?"}key=${encodeURIComponent(apiKey!)}`;
    const res = await fetch(url, {
      method,
      // The maps key is a browser key restricted by HTTP referrer, so say we're calling on the portal's behalf.
      headers: { Referer: `${portalUrl.replace(/\/$/, "")}/`, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      // Log Google's status and message, never the URL (it carries the key).
      const text = await res.text().catch(() => "");
      this.logger.warn(`Flood API ${path.split("?")[0]} → ${res.status}: ${text.replace(/\s+/g, " ").slice(0, 300)}`);
      throw new GoogleError(res.status);
    }
    return (await res.json()) as T;
  }
}

const pickStatus = (s: FloodStatus) => ({
  severity: s.severity,
  trend: s.trend,
  changeMinM: s.changeMinM,
  changeMaxM: s.changeMaxM,
  forecastStart: s.forecastStart,
  forecastEnd: s.forecastEnd,
  issuedAt: s.issuedAt,
  gaugeId: s.gaugeId,
  river: s.river,
  siteName: s.siteName,
});
