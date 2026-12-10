"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { OverlayPanel } from "primereact/overlaypanel";
import { Tag } from "primereact/tag";
import { useCallback, useEffect, useRef, useState } from "react";
import type { WeatherSpot, WeatherSummary } from "@/lib/types";

const REFRESH_MS = 30 * 60 * 1000;
const temp = (n: number | null | undefined) => (n === null || n === undefined ? "–" : `${Math.round(n)}°`);

/** The browser's position, or null when it's unavailable, denied or slow. Never throws. */
function position(): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: Math.round(p.coords.latitude * 1000) / 1000, lng: Math.round(p.coords.longitude * 1000) / 1000 }),
      () => resolve(null),
      { timeout: 8000, maximumAge: 15 * 60 * 1000 },
    );
  });
}

function WeatherIcon({ spot, size = 28 }: { spot: WeatherSpot; size?: number }) {
  if (!spot.now?.iconUri) return <i className="pi pi-cloud text-color-secondary" style={{ fontSize: size * 0.7 }} aria-hidden />;
  // eslint-disable-next-line @next/next/no-img-element -- remote SVG icon from Google's weather service
  return <img src={`${spot.now.iconUri}.svg`} alt={spot.now.description ?? ""} width={size} height={size} />;
}

/**
 * The top bar's weather: where you are now at a glance (your default or first saved location when the browser can't
 * say); click for where you are and every saved location, each with its current weather. Adding locations is in the
 * dropdown. Hidden when weather isn't set up.
 */
export function WeatherCard() {
  const panel = useRef<OverlayPanel>(null);
  const locationsHref = `/${usePathname().split("/")[1] || "dashboard"}/locations`;
  const [data, setData] = useState<WeatherSummary | null>(null);
  const [hidden, setHidden] = useState(false);

  const load = useCallback(async () => {
    const here = await position();
    const qs = here ? `?lat=${here.lat}&lng=${here.lng}` : "";
    const res = await fetch(`/api/weather/summary${qs}`).catch(() => null);
    if (!res) return;
    if (res.status === 503 || res.status === 401 || res.status === 403) return setHidden(true);
    if (res.ok) setData((await res.json()) as WeatherSummary);
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  if (hidden || !data) return null;
  // Where you are now; without the browser's position, your default (else first) saved location.
  const main = data.current ?? data.locations.find((l) => l.isDefault) ?? data.locations[0] ?? null;
  const spots = [...(data.current ? [data.current] : []), ...data.locations];
  const here = !!main && main.id === null;

  return (
    <>
      <button
        type="button"
        className="app-quicknav-link app-weather-card"
        onClick={(e) => panel.current?.toggle(e)}
        aria-haspopup="dialog"
        title={main ? `${here ? "Weather where you are" : main.name}: ${main.now?.description ?? "weather"}` : "Weather"}
        aria-label={main ? `${here ? "Weather where you are" : `Weather at ${main.name}`}: ${temp(main.now?.temperature)}. Show all locations` : "Weather. Show locations"}
      >
        {main ? (
          <>
            <WeatherIcon spot={main} size={24} />
            <strong className="text-color">{temp(main.now?.temperature)}</strong>
            <span className="hidden md:inline white-space-nowrap overflow-hidden text-overflow-ellipsis" style={{ maxWidth: "9rem" }}>
              {here ? "Where you are" : main.name}
            </span>
          </>
        ) : (
          <>
            <i className="pi pi-cloud" aria-hidden />
            <span className="hidden md:inline">Weather</span>
          </>
        )}
        <i className="pi pi-angle-down text-xs" aria-hidden />
      </button>

      <OverlayPanel ref={panel} aria-label="Weather at your locations" style={{ width: "20rem" }}>
        <div className="flex flex-column" style={{ maxHeight: "20rem", overflowY: "auto" }}>
          {spots.map((s) => (
            <div key={s.id ?? "here"} className="flex align-items-center gap-3 py-2 border-bottom-1 surface-border">
              <WeatherIcon spot={s} />
              <span className="flex flex-column flex-1 min-w-0">
                <span className="flex align-items-center gap-2">
                  {s.id === null && <i className="pi pi-map-marker text-primary text-xs" aria-hidden />}
                  <span className="font-medium white-space-nowrap overflow-hidden text-overflow-ellipsis">{s.name}</span>
                  {s.isDefault && <Tag value="Default" severity="success" rounded className="text-xs" />}
                </span>
                <small className="text-color-secondary">{s.now ? (s.now.description ?? "") + (s.now.rainChance !== null ? ` · ${s.now.rainChance}% rain` : "") : "Weather unavailable"}</small>
              </span>
              <strong className="text-lg">{temp(s.now?.temperature)}</strong>
            </div>
          ))}
          {!data.current && (
            <p className="m-0 py-2 text-color-secondary line-height-3">
              Allow location access in your browser to see the weather where you are.
            </p>
          )}
          {!data.locations.length && (
            <p className="m-0 py-2 text-color-secondary line-height-3">You have no saved locations yet. Add your farm, shop or store to see their weather here.</p>
          )}
        </div>
        <div className="flex justify-content-between align-items-center pt-2">
          <small className="text-color-secondary">Updated {new Date(data.fetchedAt).toLocaleTimeString(undefined, { timeStyle: "short" })}</small>
          <Link href={locationsHref} className="text-sm no-underline" onClick={() => panel.current?.hide()}>
            {data.locations.length ? "Manage locations" : "Add locations"}
          </Link>
        </div>
      </OverlayPanel>
    </>
  );
}
