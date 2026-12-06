"use client";

import { AdvancedMarker, APIProvider, Map, Pin, useMap } from "@vis.gl/react-google-maps";
import Link from "next/link";
import { Button } from "primereact/button";
import { Message } from "primereact/message";
import { ProgressSpinner } from "primereact/progressspinner";
import { SelectButton } from "primereact/selectbutton";
import { Tag } from "primereact/tag";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { MarketLocation, MarketSide, TraderLocation, UserLocation } from "@/lib/types";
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
}

type Remote<T> = { status: "idle" | "loading" | "error" } | { status: "ready"; data: T };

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

  // Load traders / market on first open (and again after a failure, when switching back).
  useEffect(() => {
    const load = <T,>(path: string, state: Remote<T>, set: (r: Remote<T>) => void) => {
      if (state.status === "ready" || state.status === "loading") return;
      set({ status: "loading" });
      apiRequest<T>("GET", path).then((r) => set(r.ok ? { status: "ready", data: r.data } : { status: "error" }));
    };
    if (view === "traders") load("/api/locations/traders", traders, setTraders);
    if (view === "market") load("/api/locations/market", market, setMarket);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- react to the view switch only
  }, [view]);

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
      }));
    if (view === "traders")
      return traderRows.map((l, i) => ({
        key: traderKey(l, i),
        lat: l.latitude,
        lng: l.longitude,
        title: `${l.traderName} (${SIDE_LABELS[l.side]})`,
        colors: SIDE_COLORS[l.side],
        z: 0,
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

  // What a click on a list row pans to: a single pin, or a district's pins.
  const focus = useMemo(() => {
    if (!selected) return null;
    const d = districts.find((x) => `d:${x.district}` === selected);
    if (d) return { key: selected, points: d.points };
    const p = points.find((x) => x.key === selected);
    return p ? { key: selected, points: [p] } : null;
  }, [selected, districts, points]);

  const switchView = (v: View) => {
    setView(v);
    setSelected(null);
  };

  const loading = (view === "traders" && traders.status === "loading") || (view === "market" && market.status === "loading");
  const failed = (view === "traders" && traders.status === "error") || (view === "market" && market.status === "error");
  const sideRows = view === "traders" ? traderRows : view === "market" ? marketRows : [];
  const listCount = view === "mine" ? mine.length : view === "traders" ? traderRows.length : districts.length;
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
              label={`${listOpen ? "Hide" : "Show"} ${view === "market" ? "districts" : "list"} (${listCount})`}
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

        <div className={`location-split weather-split ${apiKey ? "" : "location-split-no-map"} ${showList ? "" : "weather-split-collapsed"}`}>
          <div ref={listRef} id="weather-location-list" className="location-list" hidden={!showList}>
            {loading ? (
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
                  return (
                    <AdvancedMarker
                      key={p.key}
                      position={{ lat: p.lat, lng: p.lng }}
                      title={p.title}
                      onClick={view === "market" ? undefined : () => setSelected(p.key)}
                      zIndex={isSelected ? 2 : p.z}
                    >
                      <Pin background={colors?.background} borderColor={colors?.border} glyphColor="#fff" scale={isSelected ? 1.2 : view === "market" ? 0.8 : 1} />
                    </AdvancedMarker>
                  );
                })}
                <FitToPoints points={points} focus={focus} />
              </Map>
            </div>
          )}
        </div>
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
