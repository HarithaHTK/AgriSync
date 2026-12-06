"use client";

import { AdvancedMarker, APIProvider, Map, Pin, useMap } from "@vis.gl/react-google-maps";
import Link from "next/link";
import { Button } from "primereact/button";
import { InputSwitch } from "primereact/inputswitch";
import { Message } from "primereact/message";
import { ProgressSpinner } from "primereact/progressspinner";
import { SelectButton } from "primereact/selectbutton";
import { Tag } from "primereact/tag";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { useTheme } from "@/lib/theme";
import type {
  FloodAlert,
  FloodPoint,
  FloodResponse,
  FloodSeverity,
  MarketLocation,
  MarketSide,
  TraderLocation,
  UserLocation,
  WeatherPoint,
  WeatherResponse,
} from "@/lib/types";
import { FALLBACK_CENTER } from "../locations/geo";
import { SectionCard } from "../section-card";

const MAP_ID = "weather-overview";
/** Zoom that shows the whole island. */
const ISLAND_ZOOM = 7.5;

type View = "mine" | "traders" | "market";
const VIEWS: { label: string; value: View }[] = [
  { label: "My locations", value: "mine" },
  { label: "My traders", value: "traders" },
  { label: "Whole market", value: "market" },
];

const SIDE_COLORS: Record<MarketSide, { background: string; border: string }> = {
  BUYER: { background: "#2b7fff", border: "#1447e6" },
  SELLER: { background: "#f97316", border: "#c2410c" },
};
const SIDE_LABELS: Record<MarketSide, string> = { BUYER: "Buyer", SELLER: "Seller" };
const MINE_DEFAULT = { background: "#00a63e", border: "#016630" };
const SELECTED = { background: "#7c3aed", border: "#5b21b6" };

/** One pin on the map, whatever the view. */
interface Point {
  key: string;
  lat: number;
  lng: number;
  title: string;
  colors?: { background: string; border: string };
  z: number;
  /** Which weather point it shows ("lat,lng" rounded to 2 decimals, as the API keys them); market pins show none. */
  weatherKey?: string;
}

/** "Now" or a forecast date (YYYY-MM-DD). */
type Forecast = "now" | string;

/** Same rounding as the API, so a pin finds the forecast for its ~1 km square. */
const weatherKeyOf = (lat: number, lng: number) => `${(Math.round(lat * 100) / 100).toFixed(2)},${(Math.round(lng * 100) / 100).toFixed(2)}`;

type Coverage = "places" | "country";
const COVERAGES: { label: string; value: Coverage }[] = [
  { label: "My places", value: "places" },
  { label: "Whole country", value: "country" },
];
/** Weather and flood data are kept per view, plus once for the whole country. */
type DataKey = View | "country";

type Remote<T> = { status: "idle" | "loading" } | { status: "error"; message?: string } | { status: "ready"; data: T };

/**
 * Insights → Weather: a map of Sri Lanka with your saved locations, and switches to see your traders' locations or the
 * whole market's (each marked buyer or seller only). Traders and market load the first time they're opened.
 */
export function WeatherMapView({
  initial,
  locationsHref,
  apiKey,
  mapId,
}: {
  initial: UserLocation[] | null;
  locationsHref: string;
  apiKey: string | null;
  mapId: string;
}) {
  const mine = initial ?? [];
  const [view, setView] = useState<View>("mine");
  const [traders, setTraders] = useState<Remote<TraderLocation[]>>({ status: "idle" });
  const [market, setMarket] = useState<Remote<MarketLocation[]>>({ status: "idle" });
  const [selected, setSelected] = useState<string | null>(null);
  // The list is folded away by default so the map gets the whole width; without a map it is always shown.
  const [listOpen, setListOpen] = useState(false);
  const showList = listOpen || !apiKey;
  const listRef = useRef<HTMLDivElement>(null);
  const [theme] = useTheme();
  const [weather, setWeather] = useState<Record<DataKey, Remote<WeatherResponse>>>({
    mine: { status: "idle" },
    traders: { status: "idle" },
    market: { status: "idle" },
    country: { status: "idle" },
  });
  const [forecast, setForecast] = useState<Forecast>("now");
  // Weather on the map is on by default; turning it off is remembered in this browser.
  const [weatherOn, setWeatherOn] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem(WEATHER_PREF_KEY) === "off") setWeatherOn(false);
    } catch {
      /* storage blocked: keep the default */
    }
  }, []);
  // Flood warnings are off by default; turning them on is remembered in this browser.
  const [floodOn, setFloodOn] = useState(false);
  const [floods, setFloods] = useState<Record<DataKey, Remote<FloodResponse>>>({
    mine: { status: "idle" },
    traders: { status: "idle" },
    market: { status: "idle" },
    country: { status: "idle" },
  });
  useEffect(() => {
    try {
      if (localStorage.getItem(FLOOD_PREF_KEY) === "on") setFloodOn(true);
    } catch {
      /* storage blocked: keep the default */
    }
  }, []);
  const toggleFloods = (on: boolean) => {
    setFloodOn(on);
    try {
      localStorage.setItem(FLOOD_PREF_KEY, on ? "on" : "off");
    } catch {
      /* storage blocked: the choice lasts until the page is left */
    }
  };
  // Conditions for your own places (the current view's pins) or the whole country (all 25 districts); remembered.
  const [coverage, setCoverage] = useState<Coverage>("places");
  useEffect(() => {
    try {
      if (localStorage.getItem(COVERAGE_PREF_KEY) === "country") setCoverage("country");
    } catch {
      /* storage blocked: keep the default */
    }
  }, []);
  const changeCoverage = (c: Coverage) => {
    setCoverage(c);
    setSelected(null);
    try {
      localStorage.setItem(COVERAGE_PREF_KEY, c);
    } catch {
      /* storage blocked: the choice lasts until the page is left */
    }
  };
  const country = coverage === "country";
  /** Which weather / flood data the map shows: the view's own places, or the whole country (the same for every view). */
  const dataKey: DataKey = country ? "country" : view;
  const toggleWeather = (on: boolean) => {
    setWeatherOn(on);
    try {
      localStorage.setItem(WEATHER_PREF_KEY, on ? "on" : "off");
    } catch {
      /* storage blocked: the choice lasts until the page is left */
    }
  };

  // Load traders / market on first open (and again after a failure, when switching back).
  useEffect(() => {
    const load = <T,>(path: string, state: Remote<T>, set: (r: Remote<T>) => void) => {
      if (state.status === "ready" || state.status === "loading") return;
      set({ status: "loading" });
      apiRequest<T>("GET", path).then((r) => set(r.ok ? { status: "ready", data: r.data } : { status: "error" }));
    };
    if (view === "traders") load("/api/locations/traders", traders, setTraders);
    if (view === "market") load("/api/locations/market", market, setMarket);
    // Weather for this view (or the whole country), alongside its locations (cached per key; retried after a failure).
    const w = weather[dataKey];
    if (weatherOn && w.status !== "ready" && w.status !== "loading") {
      const v = dataKey;
      setWeather((prev) => ({ ...prev, [v]: { status: "loading" } }));
      apiRequest<WeatherResponse>("GET", `/api/weather?view=${v}`).then((r) =>
        setWeather((prev) => ({ ...prev, [v]: r.ok ? { status: "ready", data: r.data } : { status: "error", message: r.errors.join(" ") } })),
      );
    }
    // Flood warnings for this view, the same way.
    const f = floods[dataKey];
    if (floodOn && f.status !== "ready" && f.status !== "loading") {
      const v = dataKey;
      setFloods((prev) => ({ ...prev, [v]: { status: "loading" } }));
      apiRequest<FloodResponse>("GET", `/api/floods?view=${v}`).then((r) =>
        setFloods((prev) => ({ ...prev, [v]: r.ok ? { status: "ready", data: r.data } : { status: "error", message: r.errors.join(" ") } })),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- react to the view switch, the coverage and the toggles only
  }, [view, dataKey, weatherOn, floodOn]);

  useEffect(() => {
    if (!selected) return;
    listRef.current?.querySelector(`[data-point-key="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selected]);

  const traderRows = traders.status === "ready" ? traders.data : [];
  const marketRows = market.status === "ready" ? market.data : [];
  const districts = useMemo(() => summariseByDistrict(marketRows), [marketRows]);

  const points: Point[] = useMemo(() => {
    if (view === "mine")
      return mine.map((l) => ({
        key: l.id,
        lat: l.latitude,
        lng: l.longitude,
        title: l.name,
        colors: l.isDefault ? MINE_DEFAULT : undefined,
        z: l.isDefault ? 1 : 0,
        weatherKey: weatherKeyOf(l.latitude, l.longitude),
      }));
    if (view === "traders")
      return traderRows.map((l, i) => ({
        key: traderKey(l, i),
        lat: l.latitude,
        lng: l.longitude,
        title: `${l.traderName} (${SIDE_LABELS[l.side]})`,
        colors: SIDE_COLORS[l.side],
        z: 0,
        weatherKey: weatherKeyOf(l.latitude, l.longitude),
      }));
    return marketRows.map((l, i) => ({
      key: `m${i}`,
      lat: l.latitude,
      lng: l.longitude,
      title: `${SIDE_LABELS[l.side]}${l.district ? ` · ${l.district}` : ""}`,
      colors: SIDE_COLORS[l.side],
      z: 0,
    }));
  }, [view, mine, traderRows, marketRows]);


  // With weather off, nothing below shows any: no chips, badges, picker or messages (and nothing is fetched).
  const w: Remote<WeatherResponse> = weatherOn ? weather[dataKey] : { status: "idle" };
  const weatherPoints = w.status === "ready" ? w.data.points : [];
  const weatherByKey = useMemo(() => new globalThis.Map(weatherPoints.map((p) => [p.key, p])), [weatherPoints]);
  const f: Remote<FloodResponse> = floodOn ? floods[dataKey] : { status: "idle" };
  const floodPoints = f.status === "ready" ? f.data.points : [];
  const floodAlerts = f.status === "ready" ? f.data.alerts : [];
  const floodByKey = useMemo(() => new globalThis.Map(floodPoints.map((p) => [p.key, p])), [floodPoints]);
  // District chips: the market's districts, or all 25 with whole-country coverage.
  const showDistrictChips = view === "market" || country;
  const countryDistricts = useMemo(() => (country ? districtMarkers(weatherPoints, floodPoints) : []), [country, weatherPoints, floodPoints]);

  // What a click on a list row pans to: a single pin, a market district's pins, or a country district's centre.
  const focus = useMemo(() => {
    if (!selected) return null;
    if (country) {
      const c = countryDistricts.find((x) => `d:${x.label}` === selected);
      return c ? { key: selected, points: [{ key: selected, lat: c.latitude, lng: c.longitude, title: c.label, z: 0 }] } : null;
    }
    const d = districts.find((x) => `d:${x.district}` === selected);
    if (d) return { key: selected, points: d.points };
    const p = points.find((x) => x.key === selected);
    return p ? { key: selected, points: [p] } : null;
  }, [selected, country, countryDistricts, districts, points]);
  // The picker offers Now plus the days Google forecasts: the weather's (up to 10) or, with weather off, the flood
  // prediction's (capped at 10).
  const forecastDays = useMemo(() => {
    const weatherDays = weatherPoints.find((p) => p.days.length)?.days.map((d) => d.date) ?? [];
    if (weatherDays.length) return weatherDays;
    return [...new Set(floodPoints.flatMap((p) => p.days.map((d) => d.date)))].sort().slice(0, 10);
  }, [weatherPoints, floodPoints]);
  const forecastOptions = useMemo(
    () => [{ label: "Now", value: "now" }, ...forecastDays.map((d, i) => ({ label: dayLabel(d, i), value: d }))],
    [forecastDays],
  );
  // A day the current view doesn't have (yet) shows as Now.
  const shownForecast: Forecast = forecast === "now" || forecastDays.includes(forecast) ? forecast : "now";
  const dark = theme === "dark";
  const readingFor = (key: string | undefined) => {
    const wp = key ? weatherByKey.get(key) : undefined;
    return wp ? readingOf(wp, shownForecast, dark) : null;
  };
  const floodFor = (key: string | undefined) => {
    const fp = key ? floodByKey.get(key) : undefined;
    return fp ? floodReadingOf(fp, shownForecast) : null;
  };
  const floodWarnings = floodPoints.filter((p) => {
    const r = floodReadingOf(p, shownForecast);
    return r && WARNING_SEVERITIES.includes(r.severity);
  }).length;
  const floodNotEnabled = f.status === "error" && /waitlist|aren't set up/.test(f.message ?? "");
  const weatherSetupMissing = w.status === "error" && /GOOGLE_MAPS_API_KEY/.test(w.message ?? "") && !/refused/.test(w.message ?? "");

  const switchView = (v: View) => {
    setView(v);
    setSelected(null);
  };

  const loading = (view === "traders" && traders.status === "loading") || (view === "market" && market.status === "loading");
  const failed = (view === "traders" && traders.status === "error") || (view === "market" && market.status === "error");
  const sideRows = view === "traders" ? traderRows : view === "market" ? marketRows : [];
  const listCount = country ? countryDistricts.length : view === "mine" ? mine.length : view === "traders" ? traderRows.length : districts.length;
  const buyers = sideRows.filter((l) => l.side === "BUYER").length;
  const sellers = sideRows.length - buyers;

  const content = (
    <div className="flex flex-column gap-4">
      {!apiKey && (
        <Message
          severity="warn"
          className="w-full justify-content-start"
          text="Google Maps isn't set up yet: add GOOGLE_MAPS_API_KEY to the .env file. The lists below still work."
        />
      )}
      {view === "mine" && initial === null && (
        <Message severity="error" className="w-full justify-content-start" text="Couldn't load your locations. Refresh to try again." />
      )}
      {failed && (
        <Message
          severity="error"
          className="w-full justify-content-start"
          text={`Couldn't load ${view === "traders" ? "your traders' locations" : "the market's locations"}. Switch views to try again.`}
        />
      )}

      {w.status === "error" && (
        <Message
          severity={weatherSetupMissing ? "info" : "warn"}
          className="w-full justify-content-start"
          text={weatherSetupMissing ? "Weather isn't set up yet: add GOOGLE_MAPS_API_KEY to the .env file." : w.message || "Couldn't load the weather. Switch views to try again."}
        />
      )}

      {f.status === "error" && (
        <Message
          severity={floodNotEnabled ? "info" : "warn"}
          className="w-full justify-content-start"
          text={f.message || "Couldn't load flood warnings. Switch views to try again."}
        />
      )}

      <SectionCard
        title={VIEWS.find((v) => v.value === view)!.label}
        actions={
          <SelectButton value={view} options={VIEWS} allowEmpty={false} onChange={(e) => switchView(e.value as View)} aria-label="Which locations to show" />
        }
      >
        <div className="flex flex-wrap align-items-center gap-3 mb-3 text-sm text-color-secondary">
          {view === "mine" ? (
            <>
              <Legend colors={MINE_DEFAULT} label="Default" />
              <Legend label="Other locations" />
              <span>
                {mine.length} location{mine.length === 1 ? "" : "s"}
              </span>
            </>
          ) : (
            <>
              <Legend colors={SIDE_COLORS.BUYER} label={`Buyers (${buyers})`} />
              <Legend colors={SIDE_COLORS.SELLER} label={`Sellers (${sellers})`} />
              {view === "market" && <span>Approximate positions; no names are shown.</span>}
            </>
          )}
          {apiKey && (
            <Button
              type="button"
              label={`${listOpen ? "Hide" : "Show"} ${showDistrictChips ? "districts" : "list"} (${listCount})`}
              icon={listOpen ? "pi pi-chevron-left" : "pi pi-list"}
              size="small"
              outlined
              className="ml-auto"
              aria-expanded={listOpen}
              aria-controls="weather-location-list"
              onClick={() => setListOpen((o) => !o)}
            />
          )}
        </div>

        <div className="weather-forecast flex flex-wrap align-items-center gap-2 mb-3">
          <label htmlFor="weather-toggle" className="flex align-items-center gap-2 text-sm font-medium flex-shrink-0 cursor-pointer">
            <i className="pi pi-cloud" aria-hidden />
            Weather
          </label>
          <InputSwitch inputId="weather-toggle" checked={weatherOn} onChange={(e) => toggleWeather(!!e.value)} className="flex-shrink-0 mr-2" />
          <label htmlFor="flood-toggle" className="flex align-items-center gap-2 text-sm font-medium flex-shrink-0 cursor-pointer">
            <i className="pi pi-exclamation-triangle" aria-hidden />
            Floods
          </label>
          <InputSwitch inputId="flood-toggle" checked={floodOn} onChange={(e) => toggleFloods(!!e.value)} className="flex-shrink-0 mr-2" />
          <SelectButton
            value={coverage}
            options={COVERAGES}
            allowEmpty={false}
            onChange={(e) => changeCoverage(e.value as Coverage)}
            disabled={!weatherOn && !floodOn}
            className="weather-coverage flex-shrink-0"
            aria-label="Show weather and floods for"
          />
          {(w.status === "loading" || f.status === "loading") && (
            <ProgressSpinner style={{ width: "1.25rem", height: "1.25rem" }} strokeWidth="5" aria-label="Loading the forecast" />
          )}
        </div>
        {w.status !== "loading" && f.status !== "loading" && forecastDays.length > 0 && (
          <div className="weather-forecast-options mb-3">
            <SelectButton
              value={shownForecast}
              options={forecastOptions}
              allowEmpty={false}
              onChange={(e) => setForecast(e.value as Forecast)}
              aria-label="Show the forecast for"
            />
          </div>
        )}

        {f.status === "ready" && (
          <div className="flex flex-wrap align-items-center gap-3 mb-3 text-sm">
            <span className={floodWarnings ? "font-medium" : "text-color-secondary"}>
              <i className="pi pi-exclamation-triangle mr-2" style={{ color: floodWarnings ? FLOOD_COLORS.SEVERE : undefined }} aria-hidden />
              {floodPoints.length === 0
                ? "No places to check for floods in this view."
                : floodWarnings
                  ? `${floodWarnings} of ${floodPoints.length} ${showDistrictChips ? "districts are" : "places are"} near a flood warning${shownForecast === "now" ? "" : " that day"}.`
                  : `No flood warnings near ${showDistrictChips ? "these districts" : "these places"}${shownForecast === "now" ? " right now" : " that day"}.`}
              {floodAlerts.length > 0 && ` ${floodAlerts.length} river gauge${floodAlerts.length === 1 ? "" : "s"} in Sri Lanka ${floodAlerts.length === 1 ? "has" : "have"} a warning.`}
            </span>
            {(floodWarnings > 0 || floodAlerts.length > 0) &&
              WARNING_SEVERITIES.map((sev) => <Legend key={sev} colors={{ background: FLOOD_COLORS[sev], border: FLOOD_COLORS[sev] }} label={FLOOD_LABELS[sev]} />)}
          </div>
        )}

        <div className={`location-split weather-split ${apiKey ? "" : "location-split-no-map"} ${showList ? "" : "weather-split-collapsed"}`}>
          <div ref={listRef} id="weather-location-list" className="location-list" hidden={!showList}>
            {country ? (
              countryDistricts.length === 0 ? (
                w.status !== "loading" &&
                f.status !== "loading" && (
                  <Empty icon="pi-globe" title="No conditions to show yet">
                    Turn on Weather or Floods to see every district of Sri Lanka.
                  </Empty>
                )
              ) : (
                <ul className="list-none m-0 p-0 flex flex-column gap-2" aria-label="Sri Lanka by district">
                  {sortByFloodRisk(countryDistricts, shownForecast).map((d) => (
                    <Row key={d.key} id={`d:${d.label}`} selected={selected} onSelect={setSelected}>
                      <i className="pi pi-map mt-1 text-color-secondary" aria-hidden />
                      <span className="flex flex-column gap-1 min-w-0">
                        <span className="font-medium">{d.label} District</span>
                      </span>
                      <PlaceConditions
                        weather={d.weather ? readingOf(d.weather, shownForecast, dark) : null}
                        flood={d.flood ? floodReadingOf(d.flood, shownForecast) : null}
                      />
                    </Row>
                  ))}
                </ul>
              )
            ) : loading ? (
              <div className="flex justify-content-center py-5">
                <ProgressSpinner style={{ width: "2.5rem", height: "2.5rem" }} strokeWidth="4" />
              </div>
            ) : view === "mine" ? (
              mine.length === 0 ? (
                <Empty icon="pi-map-marker" title="No saved locations yet">
                  <Link href={locationsHref}>Add your farm, shop or warehouse</Link> to see it on the map.
                </Empty>
              ) : (
                <ul className="list-none m-0 p-0 flex flex-column gap-2" aria-label="Your locations">
                  {mine.map((l) => (
                    <Row key={l.id} id={l.id} selected={selected} onSelect={setSelected}>
                      <i className={`pi pi-map-marker mt-1 ${l.isDefault ? "text-primary" : "text-color-secondary"}`} aria-hidden />
                      <span className="flex flex-column gap-1 min-w-0">
                        <span className="flex align-items-center gap-2 font-medium">
                          {l.name}
                          {l.isDefault && <Tag value="Default" severity="success" rounded className="text-xs" />}
                        </span>
                        <small className="line-height-3">{l.address}</small>
                      </span>
                      <PlaceConditions weather={readingFor(weatherKeyOf(l.latitude, l.longitude))} flood={floodFor(weatherKeyOf(l.latitude, l.longitude))} />
                    </Row>
                  ))}
                </ul>
              )
            ) : view === "traders" ? (
              traderRows.length === 0 ? (
                !failed && (
                  <Empty icon="pi-users" title="None of your traders have saved locations">
                    Traders who use AgriSync appear here once they save a location.
                  </Empty>
                )
              ) : (
                <ul className="list-none m-0 p-0 flex flex-column gap-2" aria-label="Your traders' locations">
                  {traderRows.map((l, i) => (
                    <Row key={traderKey(l, i)} id={traderKey(l, i)} selected={selected} onSelect={setSelected}>
                      <i className="pi pi-map-marker mt-1" style={{ color: SIDE_COLORS[l.side].background }} aria-hidden />
                      <span className="flex flex-column gap-1 min-w-0">
                        <span className="flex align-items-center gap-2 font-medium">
                          {l.traderName}
                          <SideTag side={l.side} />
                        </span>
                        <small className="text-color-secondary">{place(l)}</small>
                      </span>
                      <PlaceConditions weather={readingFor(weatherKeyOf(l.latitude, l.longitude))} flood={floodFor(weatherKeyOf(l.latitude, l.longitude))} />
                    </Row>
                  ))}
                </ul>
              )
            ) : districts.length === 0 ? (
              !failed && (
                <Empty icon="pi-globe" title="No other locations in the market yet">
                  Buyers and sellers appear here once they save a location.
                </Empty>
              )
            ) : (
              <ul className="list-none m-0 p-0 flex flex-column gap-2" aria-label="Market locations by district">
                {districts.map((d) => (
                  <Row key={d.district} id={`d:${d.district}`} selected={selected} onSelect={setSelected}>
                    <i className="pi pi-map mt-1 text-color-secondary" aria-hidden />
                    <span className="flex flex-column gap-1 min-w-0">
                      <span className="font-medium">{d.district === UNKNOWN_DISTRICT ? d.district : `${d.district} District`}</span>
                      <small className="text-color-secondary">
                        {d.buyers} buyer{d.buyers === 1 ? "" : "s"} · {d.sellers} seller{d.sellers === 1 ? "" : "s"}
                      </small>
                    </span>
                    <PlaceConditions weather={readingFor(`district:${d.district}`)} flood={floodFor(`district:${d.district}`)} />
                  </Row>
                ))}
              </ul>
            )}
          </div>
          {apiKey && (
            <div className="location-map location-map-overview">
              <Map
                id={MAP_ID}
                mapId={mapId}
                defaultCenter={FALLBACK_CENTER}
                defaultZoom={ISLAND_ZOOM}
                gestureHandling="cooperative"
                disableDefaultUI
                zoomControl
                fullscreenControl
              >
                {points.map((p) => {
                  const isSelected = focus?.points.length === 1 && focus.key === p.key;
                  const colors = isSelected ? SELECTED : p.colors;
                  const reading = readingFor(p.weatherKey);
                  const flood = floodFor(p.weatherKey);
                  const warn = flood && WARNING_SEVERITIES.includes(flood.severity) ? flood : null;
                  return (
                    <AdvancedMarker
                      key={p.key}
                      position={{ lat: p.lat, lng: p.lng }}
                      title={[p.title, reading?.title, warn?.title].filter(Boolean).join(": ")}
                      onClick={view === "market" ? undefined : () => setSelected(p.key)}
                      zIndex={isSelected ? 3 : p.z}
                    >
                      <span className="flood-wrap">
                        {reading ? (
                          <WeatherChip reading={reading} border={colors?.border ?? DEFAULT_PIN.border} selected={isSelected} />
                        ) : (
                          <Pin background={colors?.background} borderColor={colors?.border} glyphColor="#fff" scale={isSelected ? 1.2 : view === "market" ? 0.8 : 1} />
                        )}
                        {warn && <FloodBadge severity={warn.severity} />}
                      </span>
                    </AdvancedMarker>
                  );
                })}
                {/* Market: one chip per district, at the centre of its locations, with its weather and/or flood warning. */}
                {showDistrictChips &&
                  districtMarkers(weatherPoints, floodPoints).map(({ key, label, latitude, longitude, weather: wp, flood: fp }) => {
                    const reading = wp ? readingOf(wp, shownForecast, dark) : null;
                    const flood = fp ? floodReadingOf(fp, shownForecast) : null;
                    const warn = flood && WARNING_SEVERITIES.includes(flood.severity) ? flood : null;
                    if (!reading && !warn) return null;
                    const id = `d:${label}`;
                    return (
                      <AdvancedMarker
                        key={key}
                        position={{ lat: latitude, lng: longitude }}
                        title={[label, reading?.title, warn?.title].filter(Boolean).join(": ")}
                        onClick={() => setSelected(id)}
                        zIndex={selected === id ? 3 : 2}
                      >
                        <span className="flood-wrap">
                          {reading ? (
                            <WeatherChip reading={reading} label={label} border={selected === id ? SELECTED.border : "#52525c"} selected={selected === id} />
                          ) : (
                            <span className="weather-chip" style={{ borderColor: selected === id ? SELECTED.border : "#52525c" }}>
                              <span className="weather-chip-label">{label}</span>
                            </span>
                          )}
                          {warn && <FloodBadge severity={warn.severity} />}
                        </span>
                      </AdvancedMarker>
                    );
                  })}
                {/* Every river gauge in Sri Lanka with a warning right now. */}
                {floodAlerts.map((a) => (
                  <AdvancedMarker key={`g:${a.gaugeId}`} position={{ lat: a.latitude, lng: a.longitude }} title={alertTitle(a)} zIndex={1}>
                    <span className="flood-alert-marker" style={{ background: FLOOD_COLORS[a.severity] }} aria-label={alertTitle(a)}>
                      <i className="pi pi-exclamation-triangle" aria-hidden />
                    </span>
                  </AdvancedMarker>
                ))}
                <FitToPoints points={points} focus={focus} />
              </Map>
            </div>
          )}
        </div>
        {w.status === "ready" && weatherPoints.length > 0 && (
          <small className="block mt-2 text-color-secondary">
            Weather by Google · updated {new Date(w.data.fetchedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
            {showDistrictChips && " · one forecast per district"}
          </small>
        )}
        {f.status === "ready" && (
          <small className="block mt-1 text-color-secondary">
            Flood forecasts by Google Flood Hub · river gauges within 25 km · updated{" "}
            {new Date(f.data.fetchedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
          </small>
        )}
      </SectionCard>
    </div>
  );

  return apiKey ? <APIProvider apiKey={apiKey}>{content}</APIProvider> : content;
}

const UNKNOWN_DISTRICT = "Unknown district";

interface DistrictSummary {
  district: string;
  buyers: number;
  sellers: number;
  points: Point[];
}

/** Market locations grouped by district, busiest first. */
function summariseByDistrict(rows: MarketLocation[]): DistrictSummary[] {
  const by = new globalThis.Map<string, DistrictSummary>();
  rows.forEach((l, i) => {
    const district = l.district ?? UNKNOWN_DISTRICT;
    const d = by.get(district) ?? { district, buyers: 0, sellers: 0, points: [] };
    if (l.side === "BUYER") d.buyers++;
    else d.sellers++;
    d.points.push({ key: `m${i}`, lat: l.latitude, lng: l.longitude, title: district, z: 0 });
    by.set(district, d);
  });
  return [...by.values()].sort((a, b) => b.buyers + b.sellers - (a.buyers + a.sellers) || a.district.localeCompare(b.district));
}

const traderKey = (l: TraderLocation, i: number) => `t:${l.traderId}:${i}`;

const place = (l: MarketLocation) =>
  [l.city, l.district && `${l.district} District`, l.province && `${l.province} Province`].filter(Boolean).join(" · ") || "Sri Lanka";

function Row({ id, selected, onSelect, children }: { id: string; selected: string | null; onSelect: (id: string) => void; children: ReactNode }) {
  return (
    <li data-point-key={id} className={`location-row ${selected === id ? "location-row-selected" : ""}`}>
      <button type="button" className="location-row-main flex align-items-start gap-3 w-full text-left" onClick={() => onSelect(id)}>
        {children}
      </button>
    </li>
  );
}

function SideTag({ side }: { side: MarketSide }) {
  return <Tag value={SIDE_LABELS[side]} rounded className="text-xs" style={{ background: SIDE_COLORS[side].background }} />;
}

function Legend({ colors, label }: { colors?: { background: string; border: string }; label: string }) {
  return (
    <span className="flex align-items-center gap-2">
      <span
        aria-hidden
        className="inline-block border-circle"
        style={{ width: 12, height: 12, background: colors?.background ?? "#ea4335", border: `2px solid ${colors?.border ?? "#b31412"}` }}
      />
      {label}
    </span>
  );
}

function Empty({ icon, title, children }: { icon: string; title: string; children: ReactNode }) {
  return (
    <div className="flex flex-column align-items-center text-center gap-2 py-5">
      <i className={`pi ${icon} text-4xl text-color-secondary`} aria-hidden />
      <span className="font-medium">{title}</span>
      <small className="text-color-secondary">{children}</small>
    </div>
  );
}

/** Fits the map to the pins whenever the view's pins change (the island when there are none), and to a row when one is clicked. */
function FitToPoints({ points, focus }: { points: Point[]; focus: { key: string; points: Point[] } | null }) {
  const map = useMap(MAP_ID);
  const key = points.map((p) => `${p.key}:${p.lat}:${p.lng}`).join("|");
  useEffect(() => {
    if (map) fit(map, points, ISLAND_ZOOM, 12);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refit only when the pins change
  }, [map, key]);
  useEffect(() => {
    if (map && focus) fit(map, focus.points, ISLAND_ZOOM, 13);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follow the selection only
  }, [map, focus?.key]);
  return null;
}

function fit(map: google.maps.Map, points: Point[], emptyZoom: number, singleZoom: number) {
  if (points.length === 0) {
    map.setCenter(FALLBACK_CENTER);
    map.setZoom(emptyZoom);
  } else if (points.length === 1 || points.every((p) => p.lat === points[0].lat && p.lng === points[0].lng)) {
    map.panTo({ lat: points[0].lat, lng: points[0].lng });
    map.setZoom(singleZoom);
  } else {
    const bounds = new google.maps.LatLngBounds();
    points.forEach((p) => bounds.extend({ lat: p.lat, lng: p.lng }));
    map.fitBounds(bounds, 48);
  }
}

/** localStorage keys for the weather and flood on/off choices ("on" / "off") and the coverage. */
const WEATHER_PREF_KEY = "agrisync.weatherMap";
const COVERAGE_PREF_KEY = "agrisync.mapCoverage";
const FLOOD_PREF_KEY = "agrisync.floodMap";

const WARNING_SEVERITIES: FloodSeverity[] = ["EXTREME", "SEVERE", "ABOVE_NORMAL"];
const FLOOD_COLORS: Record<FloodSeverity, string> = {
  EXTREME: "#7f1d1d",
  SEVERE: "#dc2626",
  ABOVE_NORMAL: "#f59e0b",
  NO_FLOODING: "#16a34a",
  UNKNOWN: "#71717a",
};
const FLOOD_LABELS: Record<FloodSeverity, string> = {
  EXTREME: "Extreme flood risk",
  SEVERE: "Severe flood risk",
  ABOVE_NORMAL: "Above normal",
  NO_FLOODING: "No flooding",
  UNKNOWN: "Unknown",
};
const TREND_LABELS = { RISE: "rising", FALL: "falling", NO_CHANGE: "steady" } as const;

interface FloodReading {
  severity: FloodSeverity;
  /** Whether this is a prediction for the chosen day (vs the latest status). */
  predicted: boolean;
  title: string;
}

/** A place's flood outlook for the chosen time: the day's prediction when there is one, else the latest status. */
function floodReadingOf(fp: FloodPoint, forecast: Forecast): FloodReading | null {
  const s = fp.status;
  if (!s) return null;
  const where = [s.river, s.siteName].filter(Boolean).join(", ") || "nearest river gauge";
  const day = forecast === "now" ? undefined : fp.days.find((d) => d.date === forecast);
  if (day) return { severity: day.severity, predicted: true, title: `${FLOOD_LABELS[day.severity]} predicted (${where}, ${s.distanceKm} km away)` };
  const parts = [
    FLOOD_LABELS[s.severity],
    s.trend && `water ${TREND_LABELS[s.trend]}`,
    s.changeMinM !== null && s.changeMaxM !== null && `${s.changeMinM} to ${s.changeMaxM} m expected`,
    s.forecastEnd && `forecast to ${new Date(s.forecastEnd).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })}`,
    `${where}, ${s.distanceKm} km away`,
  ];
  return { severity: s.severity, predicted: false, title: parts.filter(Boolean).join(" · ") };
}

const alertTitle = (a: FloodAlert) =>
  [
    FLOOD_LABELS[a.severity],
    [a.river, a.siteName].filter(Boolean).join(", ") || "River gauge",
    a.trend && `water ${TREND_LABELS[a.trend]}`,
  ]
    .filter(Boolean)
    .join(" · ");

/** Market districts that have weather, a flood outlook, or both. */
function districtMarkers(weather: WeatherPoint[], floods: FloodPoint[]) {
  const by = new globalThis.Map<string, { key: string; label: string; latitude: number; longitude: number; weather?: WeatherPoint; flood?: FloodPoint }>();
  for (const w of weather) by.set(w.key, { key: w.key, label: w.label, latitude: w.latitude, longitude: w.longitude, weather: w });
  for (const f of floods) {
    const d = by.get(f.key);
    if (d) d.flood = f;
    else by.set(f.key, { key: f.key, label: f.label, latitude: f.latitude, longitude: f.longitude, flood: f });
  }
  return [...by.values()];
}

/** A small warning badge on a pin or chip near a flood warning. */
function FloodBadge({ severity }: { severity: FloodSeverity }) {
  return (
    <span className="flood-badge" style={{ background: FLOOD_COLORS[severity] }} aria-label={FLOOD_LABELS[severity]}>
      <i className="pi pi-exclamation-triangle" aria-hidden />
    </span>
  );
}

/** Weather and flood outlook on a list row. */
function PlaceConditions({ weather, flood }: { weather: Reading | null; flood: FloodReading | null }) {
  if (!weather && !flood) return null;
  return (
    <span className="ml-auto flex flex-column align-items-end gap-1 flex-shrink-0">
      <WeatherBadge reading={weather} />
      {flood && (
        <Tag
          value={FLOOD_LABELS[flood.severity]}
          icon={WARNING_SEVERITIES.includes(flood.severity) ? "pi pi-exclamation-triangle" : undefined}
          rounded
          className="text-xs"
          style={{ background: FLOOD_COLORS[flood.severity] }}
          title={flood.title}
        />
      )}
    </span>
  );
}

/** Google Maps' default pin colours, for chips on pins that have no colour of their own. */
const DEFAULT_PIN = { background: "#ea4335", border: "#b31412" };

interface Reading {
  icon: string | null;
  /** Short text on the chip: "29°" now, "31° / 24°" for a day. */
  temp: string;
  rain: number | null;
  /** Tooltip: description, temperatures, rain, wind. */
  title: string;
}

const deg = (n: number | null) => (n === null ? "–" : `${Math.round(n)}°`);

/** What a place's weather looks like for the chosen time; null when Google had nothing for it. */
function readingOf(wp: WeatherPoint, forecast: Forecast, dark: boolean): Reading | null {
  const icon = (uri: string | null) => (uri ? `${uri}${dark ? "_dark" : ""}.svg` : null);
  if (forecast === "now") {
    const n = wp.now;
    if (!n) return null;
    const parts = [
      n.description,
      n.temperature !== null && `${deg(n.temperature)}C${n.feelsLike !== null ? ` (feels ${deg(n.feelsLike)})` : ""}`,
      n.rainChance !== null && `${n.rainChance}% chance of rain`,
      n.humidity !== null && `${n.humidity}% humidity`,
      n.windKph !== null && `wind ${Math.round(n.windKph)} km/h`,
    ];
    return { icon: icon(n.iconUri), temp: deg(n.temperature), rain: n.rainChance, title: parts.filter(Boolean).join(" · ") };
  }
  const d = wp.days.find((x) => x.date === forecast);
  if (!d) return null;
  const parts = [
    d.description,
    `${deg(d.maxTemp)} / ${deg(d.minTemp)}`,
    d.rainChance !== null && `${d.rainChance}% chance of rain${d.rainMm ? ` (${d.rainMm} mm)` : ""}`,
    d.windKph !== null && `wind up to ${Math.round(d.windKph)} km/h`,
  ];
  return { icon: icon(d.iconUri), temp: `${deg(d.maxTemp)} / ${deg(d.minTemp)}`, rain: d.rainChance, title: parts.filter(Boolean).join(" · ") };
}

/** "Today", "Tomorrow", then "Tue 8". Dates are the location's local dates, so they're read without a time zone shift. */
function dayLabel(date: string, index: number): string {
  if (index === 0) return "Today";
  if (index === 1) return "Tomorrow";
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString([], { weekday: "short", day: "numeric" });
}

/** The weather marked on the map: icon and temperature in a pill whose border keeps the pin's colour. */
function WeatherChip({ reading, border, label, selected }: { reading: Reading; border: string; label?: string; selected?: boolean }) {
  return (
    <span className={`weather-chip ${selected ? "weather-chip-selected" : ""}`} style={{ borderColor: border }}>
      {reading.icon && <img src={reading.icon} alt="" width={22} height={22} />}
      <span className="weather-chip-temp">{reading.temp}</span>
      {label && <span className="weather-chip-label">{label}</span>}
    </span>
  );
}

/** The same weather, compact, on a list row. */
function WeatherBadge({ reading }: { reading: Reading | null }) {
  if (!reading) return null;
  return (
    <span className="weather-badge ml-auto flex align-items-center gap-1 flex-shrink-0 text-sm" title={reading.title}>
      {reading.icon && <img src={reading.icon} alt="" width={20} height={20} />}
      <span className="font-medium">{reading.temp}</span>
      {reading.rain !== null && (
        <span className="text-color-secondary">
          <i className="pi pi-cloud text-xs mr-1" aria-hidden />
          {reading.rain}%
        </span>
      )}
    </span>
  );
}

/** Districts with a flood warning first (worst first), then by name. */
function sortByFloodRisk<T extends { label: string; flood?: FloodPoint }>(rows: T[], forecast: Forecast): T[] {
  const rank = (r: T) => {
    const sev = r.flood ? floodReadingOf(r.flood, forecast)?.severity : undefined;
    const i = sev ? WARNING_SEVERITIES.indexOf(sev) : -1;
    return i === -1 ? WARNING_SEVERITIES.length : i;
  };
  return [...rows].sort((a, b) => rank(a) - rank(b) || a.label.localeCompare(b.label));
}
