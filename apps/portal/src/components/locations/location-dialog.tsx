"use client";

import { AdvancedMarker, Map, useMap, useMapsLibrary } from "@vis.gl/react-google-maps";
import { Button } from "primereact/button";
import { Checkbox } from "primereact/checkbox";
import { Dialog } from "primereact/dialog";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { useTheme } from "@/lib/theme";
import type { UserLocation } from "@/lib/types";
import { FormErrors } from "../form-errors";
import { FALLBACK_CENTER, toLatLng } from "./geo";

type LatLng = google.maps.LatLngLiteral;
const PICKER_MAP_ID = "location-picker";

/**
 * Add a location (no `location`) or edit one. The map opens on the user's current position when adding (browser
 * geolocation), and the pin can be dragged, moved by clicking the map, or set by searching an address (Places API).
 * Moving the pin fills the address from the Geocoding API until the user types their own. Must render inside <APIProvider>.
 */
export function LocationDialog({
  location,
  mapId,
  startAt,
  onClose,
  onSaved,
}: {
  location?: UserLocation;
  mapId: string;
  /** Where to start when adding and the browser won't share its position (usually the default location). */
  startAt?: UserLocation;
  onClose: () => void;
  onSaved: (l: UserLocation) => void;
}) {
  const [name, setName] = useState(location?.name ?? "");
  const [address, setAddress] = useState(location?.address ?? "");
  const [placeId, setPlaceId] = useState<string | null>(location?.placeId ?? null);
  const [pin, setPin] = useState<LatLng | null>(location ? toLatLng(location) : null);
  const [isDefault, setIsDefault] = useState(location?.isDefault ?? false);
  const [addressTouched, setAddressTouched] = useState(!!location);
  const [locating, setLocating] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [theme] = useTheme();
  const map = useMap(PICKER_MAP_ID);
  const geocodingLib = useMapsLibrary("geocoding");
  const geocoder = useRef<google.maps.Geocoder | null>(null);
  const formId = "location-form";

  useEffect(() => {
    if (geocodingLib) geocoder.current = new geocodingLib.Geocoder();
  }, [geocodingLib]);

  /** Moves the pin (and the map); fills the address from the geocoder unless the user typed one. */
  const placePin = useCallback(
    async (at: LatLng, opts: { pan?: boolean; address?: string; placeId?: string | null } = {}) => {
      setPin(at);
      if (opts.pan && map) {
        map.panTo(at);
        if ((map.getZoom() ?? 0) < 15) map.setZoom(16);
      }
      if (opts.address !== undefined) {
        setAddress(opts.address);
        setPlaceId(opts.placeId ?? null);
        setAddressTouched(false);
        return;
      }
      if (addressTouched || !geocoder.current) return;
      try {
        const { results } = await geocoder.current.geocode({ location: at });
        if (results[0]) {
          setAddress(results[0].formatted_address);
          setPlaceId(results[0].place_id);
        }
      } catch {
        // No address for this spot (or Geocoding API not enabled); the user can type one.
      }
    },
    [map, addressTouched],
  );

  const useCurrentLocation = useCallback(() => {
    if (!("geolocation" in navigator)) return setHint("Your browser can't share its location. Move the pin or search instead.");
    setLocating(true);
    setHint(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        void placePin({ lat: pos.coords.latitude, lng: pos.coords.longitude }, { pan: true });
      },
      () => {
        setLocating(false);
        setHint("Couldn't get your current location. Drag the pin, click the map or search an address.");
        setPin((p: LatLng | null) => p ?? (startAt ? toLatLng(startAt) : FALLBACK_CENTER));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }, [placePin, startAt]);

  // Adding: start on the user's current position once the map and geocoder are ready.
  const started = useRef(false);
  useEffect(() => {
    if (location || started.current || !map || !geocodingLib) return;
    started.current = true;
    useCurrentLocation();
  }, [location, map, geocodingLib, useCurrentLocation]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems = [
      !name.trim() && "Enter a name for this location.",
      !address.trim() && "Enter the address.",
      !pin && "Pin the location on the map.",
    ].filter(Boolean) as string[];
    if (problems.length) return setErrors(problems);
    const body = {
      name: name.trim(),
      address: address.trim(),
      latitude: pin!.lat,
      longitude: pin!.lng,
      placeId,
      ...(isDefault && !location?.isDefault ? { isDefault: true } : {}),
    };
    setBusy(true);
    setErrors([]);
    const res = location
      ? await apiRequest<UserLocation>("PATCH", `/api/locations/${location.id}`, body)
      : await apiRequest<UserLocation>("POST", "/api/locations", body);
    setBusy(false);
    return res.ok ? onSaved(res.data) : setErrors(res.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "48rem" }}
      breakpoints={{ "768px": "95vw" }}
      header={location ? `Edit ${location.name}` : "Add location"}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="submit" form={formId} label={busy ? "Saving…" : location ? "Save changes" : "Save location"} icon="pi pi-check" loading={busy} />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />

        <div className="flex flex-wrap align-items-center gap-2">
          <PlaceSearch
            onPick={(at, addr, id) => void placePin(at, { pan: true, address: addr, placeId: id })}
            bias={pin}
          />
          <Button
            type="button"
            label="Use my current location"
            icon="pi pi-compass"
            size="small"
            outlined
            loading={locating}
            onClick={useCurrentLocation}
          />
        </div>
        {hint && <small className="text-color-secondary">{hint}</small>}
        <div className="location-map location-map-picker">
          <Map
            id={PICKER_MAP_ID}
            mapId={mapId}
            defaultCenter={pin ?? (startAt ? toLatLng(startAt) : FALLBACK_CENTER)}
            defaultZoom={pin ? 16 : startAt ? 13 : 7}
            gestureHandling="greedy"
            clickableIcons={false}
            streetViewControl={false}
            mapTypeControl={false}
            colorScheme={theme === "dark" ? "DARK" : "LIGHT"}
            onClick={(e) => e.detail.latLng && void placePin(e.detail.latLng)}
          >
            {pin && (
              <AdvancedMarker
                position={pin}
                draggable
                title="Drag to move"
                onDragEnd={(e) => e.latLng && void placePin(e.latLng.toJSON())}
              />
            )}
          </Map>
        </div>
        <small className="text-color-secondary">
          {pin ? `Pinned at ${pin.lat.toFixed(6)}, ${pin.lng.toFixed(6)}. Drag the pin or click the map to adjust.` : "Finding your location…"}
        </small>

        <div className="flex flex-column gap-2">
          <label htmlFor="location-name">Name</label>
          <InputText id="location-name" value={name} maxLength={100} placeholder="e.g. Home farm, Kandy shop" onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="location-address">Address</label>
          <InputTextarea
            id="location-address"
            value={address}
            rows={2}
            maxLength={300}
            autoResize
            placeholder="Filled in from the map; you can edit it"
            onChange={(e) => {
              setAddress(e.target.value);
              setAddressTouched(true);
            }}
          />
        </div>
        {!location?.isDefault ? (
          <div className="flex align-items-center gap-2">
            <Checkbox inputId="location-default" checked={isDefault} onChange={(e) => setIsDefault(!!e.checked)} />
            <label htmlFor="location-default">Make this my default location</label>
          </div>
        ) : (
          <small className="text-color-secondary">
            <i className="pi pi-star-fill text-primary mr-1" aria-hidden />
            This is your default location.
          </small>
        )}
      </form>
    </Dialog>
  );
}

/** Address search box using Google's Place Autocomplete element (Places API (New)). */
function PlaceSearch({ onPick, bias }: { onPick: (at: LatLng, address: string, placeId: string) => void; bias: LatLng | null }) {
  const places = useMapsLibrary("places");
  const host = useRef<HTMLDivElement>(null);
  const element = useRef<google.maps.places.PlaceAutocompleteElement | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;

  useEffect(() => {
    if (!places || !host.current) return;
    const el = new places.PlaceAutocompleteElement({});
    el.className = "location-search";
    el.setAttribute("placeholder", "Search an address or place");
    const onSelect = async (event: Event) => {
      const { placePrediction } = event as google.maps.places.PlacePredictionSelectEvent;
      const place = placePrediction.toPlace();
      await place.fetchFields({ fields: ["formattedAddress", "location", "id", "displayName"] });
      if (place.location) pick.current(place.location.toJSON(), place.formattedAddress ?? place.displayName ?? "", place.id);
    };
    el.addEventListener("gmp-select", onSelect);
    host.current.appendChild(el);
    element.current = el;
    return () => {
      el.removeEventListener("gmp-select", onSelect);
      el.remove();
      element.current = null;
    };
  }, [places]);

  // Prefer results near the pin.
  useEffect(() => {
    if (element.current && bias) element.current.locationBias = { center: bias, radius: 50000 };
  }, [bias]);

  return <div ref={host} className="flex-1" style={{ minWidth: "14rem" }} aria-label="Search an address" />;
}
