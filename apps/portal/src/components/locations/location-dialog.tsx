"use client";

import { AdvancedMarker, Map, useMap, useMapsLibrary } from "@vis.gl/react-google-maps";
import { Button } from "primereact/button";
import { Checkbox } from "primereact/checkbox";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { useTheme } from "@/lib/theme";
import type { UserLocation } from "@/lib/types";
import { FormErrors } from "../form-errors";
import { FALLBACK_CENTER, toLatLng } from "./geo";
import {
  type AddressComponent,
  type AddressParts,
  buildAddress,
  type City,
  EMPTY_PARTS,
  fromGeocoder,
  fromPlaces,
  geocodeQuery,
  inSriLanka,
  matchGoogleAddress,
  useSriLankaRegions,
} from "./regions";

type LatLng = google.maps.LatLngLiteral;
const PICKER_MAP_ID = "location-picker";

const partsOf = (l?: UserLocation): AddressParts =>
  l
    ? {
        addressLine1: l.addressLine1 ?? "",
        addressLine2: l.addressLine2 ?? "",
        city: l.city ?? "",
        district: l.district ?? "",
        province: l.province ?? "",
      }
    : EMPTY_PARTS;

/**
 * Add a location (no `location`) or edit one (Sri Lanka only). Map on the left, address on the right.
 *
 * Pin → address: the map opens on the browser's current position when adding; moving the pin (drag, click, current
 * location) reverse-geocodes it. Google's formatted address is shown read-only, and its parts are matched to the
 * Sri Lanka dataset to fill line 1 / line 2 / city / district / province, until the user edits a part themselves.
 * Picking a search result always fills everything.
 *
 * Address → pin: when the user picks a city / district / province or leaves an address line, the typed address is
 * geocoded and the pin moves there so they can confirm (or the city's centre if Google can't find it). "Pin this
 * address" does the same on demand. Must render inside <APIProvider>.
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
  const { regions, failed: regionsFailed } = useSriLankaRegions();
  const [name, setName] = useState(location?.name ?? "");
  const [formatted, setFormatted] = useState(location?.address ?? "");
  const [placeId, setPlaceId] = useState<string | null>(location?.placeId ?? null);
  const [parts, setPartsState] = useState<AddressParts>(partsOf(location));
  const [pin, setPin] = useState<LatLng | null>(location ? toLatLng(location) : null);
  const [isDefault, setIsDefault] = useState(location?.isDefault ?? false);
  const [locating, setLocating] = useState(false);
  const [pinning, setPinning] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [theme] = useTheme();
  const map = useMap(PICKER_MAP_ID);
  const geocodingLib = useMapsLibrary("geocoding");
  const geocoder = useRef<google.maps.Geocoder | null>(null);
  const formId = "location-form";

  // Refs so async geocoder callbacks see the latest values.
  const partsRef = useRef(parts);
  const setParts = useCallback((next: AddressParts) => {
    partsRef.current = next;
    setPartsState(next);
  }, []);
  /** True once the user edits a part by hand (editing an existing location starts that way): pin moves then keep their parts. */
  const manual = useRef(!!location?.city);
  const lastQuery = useRef<string | null>(null);
  const regionsRef = useRef(regions);
  regionsRef.current = regions;

  useEffect(() => {
    if (geocodingLib) geocoder.current = new geocodingLib.Geocoder();
  }, [geocodingLib]);

  const panTo = useCallback(
    (at: LatLng) => {
      if (!map) return;
      map.panTo(at);
      if ((map.getZoom() ?? 0) < 15) map.setZoom(16);
    },
    [map],
  );

  /** Applies a Google result: formatted address + place id always; the parts unless the user has typed their own. */
  const applyGoogle = useCallback(
    (components: AddressComponent[], address: string, id: string | null, opts: { fillParts: boolean }) => {
      setFormatted(address);
      setPlaceId(id);
      const idx = regionsRef.current;
      if (opts.fillParts && idx) {
        const matched = matchGoogleAddress(components, address, idx);
        setParts(matched);
        manual.current = false;
        lastQuery.current = geocodeQuery(matched);
        const missing = [!matched.city && "city", !matched.district && "district", !matched.province && "province"].filter(Boolean);
        if (missing.length) setHint(`Google didn't give a ${missing.join(" / ")} we recognise here; choose it below.`);
      }
    },
    [setParts],
  );

  /** Pin → address. */
  const reverseGeocode = useCallback(
    async (at: LatLng, opts: { fillParts?: boolean } = {}) => {
      if (!geocoder.current) return;
      try {
        const { results } = await geocoder.current.geocode({ location: at });
        const r = results[0];
        if (r) applyGoogle(fromGeocoder(r.address_components), r.formatted_address, r.place_id, { fillParts: opts.fillParts ?? !manual.current });
      } catch {
        setHint("Google has no address for this spot. Fill in the address below.");
      }
    },
    [applyGoogle],
  );

  /** Moves the pin from the map (drag, click, current location). */
  const movePin = useCallback(
    (at: LatLng, opts: { pan?: boolean } = {}) => {
      if (!inSriLanka(at)) {
        setHint("Locations must be in Sri Lanka. Move the pin onto Sri Lanka.");
        return;
      }
      setHint(null);
      setPin(at);
      if (opts.pan) panTo(at);
      void reverseGeocode(at);
    },
    [panTo, reverseGeocode],
  );

  /** Address → pin: geocodes the typed address (restricted to Sri Lanka) and moves the pin there. */
  const pinFromParts = useCallback(
    async (p: AddressParts, opts: { force?: boolean } = {}) => {
      const query = geocodeQuery(p);
      if (!p.addressLine1 && !p.city && !p.district) return;
      if (!opts.force && query === lastQuery.current) return;
      lastQuery.current = query;
      const fallbackToCity = (why: string) => {
        const city: City | undefined = regionsRef.current?.city(p.city, p.district);
        if (city?.lat != null && city.lng != null) {
          const at = { lat: city.lat, lng: city.lng };
          setPin(at);
          panTo(at);
          setFormatted(buildAddress(p));
          setPlaceId(null);
          setHint(`${why} Pinned the centre of ${city.name}; drag the pin to the exact spot.`);
        } else setHint(`${why} Drag the pin to the right spot.`);
      };
      if (!geocoder.current) return fallbackToCity("The map isn't ready yet.");
      setPinning(true);
      try {
        const { results } = await geocoder.current.geocode({ address: query, componentRestrictions: { country: "LK" } });
        const r = results[0];
        const at = r?.geometry.location.toJSON();
        if (!r || !at || !inSriLanka(at)) return fallbackToCity("Google couldn't find that address.");
        setPin(at);
        panTo(at);
        applyGoogle(fromGeocoder(r.address_components), r.formatted_address, r.place_id, { fillParts: false });
        setHint(
          r.geometry.location_type === "APPROXIMATE"
            ? "Pinned the area of your address (approximate); drag the pin to the exact spot to confirm."
            : "Pinned from your address; drag the pin if it's not quite right.",
        );
      } catch {
        fallbackToCity("Google couldn't find that address.");
      } finally {
        setPinning(false);
      }
    },
    [panTo, applyGoogle],
  );

  const useCurrentLocation = useCallback(() => {
    if (!("geolocation" in navigator)) return setHint("Your browser can't share its location. Move the pin or search instead.");
    setLocating(true);
    setHint(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        movePin({ lat: pos.coords.latitude, lng: pos.coords.longitude }, { pan: true });
      },
      () => {
        setLocating(false);
        setHint("Couldn't get your current location. Drag the pin, click the map, search, or fill in the address.");
        setPin((p: LatLng | null) => p ?? (startAt ? toLatLng(startAt) : FALLBACK_CENTER));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }, [movePin, startAt]);

  // On open, once the map, geocoder and regions are ready: adding starts at the current position; editing a location
  // saved before address parts existed fills them from its pin.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !map || !geocodingLib || !regions) return;
    started.current = true;
    if (!location) useCurrentLocation();
    else if (!location.city) void reverseGeocode(toLatLng(location), { fillParts: true });
  }, [location, map, geocodingLib, regions, useCurrentLocation, reverseGeocode]);

  // ---- Manual edits (each marks the parts as the user's own and re-pins) ----
  function editParts(next: AddressParts, repin: boolean) {
    manual.current = true;
    setParts(next);
    if (repin) void pinFromParts(next);
  }

  function onProvince(province: string) {
    const keepDistrict = regions?.district(parts.district)?.provinceId === regions?.province(province)?.id;
    editParts({ ...parts, province, district: keepDistrict ? parts.district : "", city: keepDistrict ? parts.city : "" }, true);
  }
  function onDistrict(district: string) {
    const d = regions?.district(district);
    const keepCity = !!d && regions?.city(parts.city, district) !== undefined;
    editParts({ ...parts, district, province: d ? regions!.provinceOf(d).name : parts.province, city: keepCity ? parts.city : "" }, true);
  }
  function onCity(cityId: number | null) {
    const c = cityId == null ? undefined : regions?.cities.find((x) => x.id === cityId);
    if (!c) return editParts({ ...parts, city: "" }, false);
    const d = regions!.districtOf(c);
    editParts({ ...parts, city: c.name, district: d.name, province: regions!.provinceOf(d).name }, true);
  }

  // ---- Dropdown options ----
  const provinceOptions = useMemo(() => (regions?.provinces ?? []).map((p) => ({ label: p.name, value: p.name })), [regions]);
  const districtOptions = useMemo(
    () => (regions ? regions.districtsIn(parts.province).map((d) => ({ label: d.name, value: d.name })) : []),
    [regions, parts.province],
  );
  const cityOptions = useMemo(() => {
    if (!regions) return [];
    const scoped = !!regions.district(parts.district);
    return regions.citiesIn(parts.district).map((c) => ({
      label: scoped ? c.name : `${c.name} — ${regions.districtOf(c).name}`,
      value: c.id,
    }));
  }, [regions, parts.district]);
  const cityValue = regions?.city(parts.city, parts.district)?.id ?? null;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems = [
      !name.trim() && "Enter a name for this location.",
      !parts.addressLine1.trim() && "Enter address line 1.",
      !parts.city && "Choose the city.",
      !parts.district && "Choose the district.",
      !parts.province && "Choose the province.",
      !pin && "Pin the location on the map.",
    ].filter(Boolean) as string[];
    if (problems.length) return setErrors(problems);
    const body = {
      name: name.trim(),
      address: (formatted.trim() || buildAddress(parts)).slice(0, 300),
      addressLine1: parts.addressLine1.trim(),
      addressLine2: parts.addressLine2.trim() || null,
      city: parts.city,
      district: parts.district,
      province: parts.province,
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

  const regionsLoading = !regions && !regionsFailed;

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "68rem" }}
      breakpoints={{ "1100px": "95vw" }}
      header={location ? `Edit ${location.name}` : "Add location"}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="submit" form={formId} label={busy ? "Saving…" : location ? "Save changes" : "Save location"} icon="pi pi-check" loading={busy} />
        </div>
      }
    >
      <form id={formId} className="grid" onSubmit={onSubmit} noValidate>
        <div className="col-12">
          <FormErrors errors={errors} />
        </div>

        {/* Map */}
        <div className="col-12 lg:col-6 flex flex-column gap-2">
          <div className="flex flex-wrap align-items-center gap-2">
            <PlaceSearch
              bias={pin}
              onPick={(at, place) => {
                setHint(null);
                setPin(at);
                panTo(at);
                applyGoogle(fromPlaces(place.addressComponents), place.formattedAddress ?? place.displayName ?? "", place.id, { fillParts: true });
              }}
            />
            <Button type="button" icon="pi pi-compass" outlined size="small" loading={locating} onClick={useCurrentLocation} aria-label="Use my current location" tooltip="Use my current location" tooltipOptions={{ position: "top" }} />
          </div>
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
              restriction={{ latLngBounds: { south: 5.7, north: 10.1, west: 79.4, east: 82.1 }, strictBounds: false }}
              onClick={(e) => e.detail.latLng && movePin(e.detail.latLng)}
            >
              {pin && <AdvancedMarker position={pin} draggable title="Drag to move" onDragEnd={(e) => e.latLng && movePin(e.latLng.toJSON())} />}
            </Map>
          </div>
          <small className="text-color-secondary line-height-3">
            {hint ?? (pin ? `Pinned at ${pin.lat.toFixed(6)}, ${pin.lng.toFixed(6)}. Drag the pin or click the map to adjust.` : "Finding your location…")}
          </small>
        </div>

        {/* Address */}
        <div className="col-12 lg:col-6 flex flex-column gap-3">
          <div className="flex flex-column gap-2">
            <label htmlFor="location-name">Name</label>
            <InputText id="location-name" value={name} maxLength={100} placeholder="e.g. Home farm, Kandy shop" onChange={(e) => setName(e.target.value)} autoFocus />
          </div>

          <div className="flex flex-column gap-2">
            <label htmlFor="location-formatted" className="flex align-items-center gap-2">
              Formatted address
              <small className="text-color-secondary font-normal">from Google Maps</small>
            </label>
            <InputTextarea
              id="location-formatted"
              value={formatted}
              placeholder="Appears when you pin a place"
              rows={2}
              autoResize
              readOnly
              tabIndex={-1}
              className="location-readonly"
            />
          </div>

          {regionsFailed && <small className="text-red-500">Couldn&apos;t load the list of cities. Close and reopen to try again.</small>}

          <div className="flex flex-column gap-2">
            <label htmlFor="location-line1">Address line 1</label>
            <InputText
              id="location-line1"
              value={parts.addressLine1}
              maxLength={150}
              placeholder="House number and street, or farm name"
              onChange={(e) => editParts({ ...parts, addressLine1: e.target.value }, false)}
              onBlur={() => void pinFromParts(partsRef.current)}
            />
          </div>
          <div className="flex flex-column gap-2">
            <label htmlFor="location-line2">
              Address line 2 <small className="text-color-secondary font-normal">(optional)</small>
            </label>
            <InputText
              id="location-line2"
              value={parts.addressLine2}
              maxLength={150}
              placeholder="Area, village or landmark"
              onChange={(e) => editParts({ ...parts, addressLine2: e.target.value }, false)}
              onBlur={() => void pinFromParts(partsRef.current)}
            />
          </div>

          <div className="grid">
            <div className="col-12 sm:col-6 flex flex-column gap-2">
              <label htmlFor="location-city">City</label>
              <Dropdown
                inputId="location-city"
                value={cityValue}
                options={cityOptions}
                onChange={(e) => onCity(e.value ?? null)}
                filter
                filterBy="label"
                showClear
                placeholder={regionsLoading ? "Loading…" : "Choose city"}
                disabled={!regions}
                virtualScrollerOptions={{ itemSize: 38 }}
                emptyFilterMessage="No city by that name"
                className="w-full"
              />
            </div>
            <div className="col-12 sm:col-6 flex flex-column gap-2">
              <label htmlFor="location-district">District</label>
              <Dropdown
                inputId="location-district"
                value={parts.district || null}
                options={districtOptions}
                onChange={(e) => onDistrict(e.value ?? "")}
                filter
                showClear
                placeholder={regionsLoading ? "Loading…" : "Choose district"}
                disabled={!regions}
                className="w-full"
              />
            </div>
            <div className="col-12 sm:col-6 flex flex-column gap-2">
              <label htmlFor="location-province">Province</label>
              <Dropdown
                inputId="location-province"
                value={parts.province || null}
                options={provinceOptions}
                onChange={(e) => onProvince(e.value ?? "")}
                filter
                showClear
                placeholder={regionsLoading ? "Loading…" : "Choose province"}
                disabled={!regions}
                className="w-full"
              />
            </div>
            <div className="col-12 sm:col-6 flex flex-column gap-2">
              <label htmlFor="location-country">Country</label>
              <InputText id="location-country" value={regions?.country ?? "Sri Lanka"} readOnly tabIndex={-1} className="location-readonly" />
            </div>
          </div>

          <div className="flex flex-wrap align-items-center gap-3">
            <Button
              type="button"
              label="Pin this address"
              icon="pi pi-map-marker"
              size="small"
              outlined
              loading={pinning}
              disabled={!parts.addressLine1 && !parts.city && !parts.district}
              onClick={() => void pinFromParts(partsRef.current, { force: true })}
            />
            {pin && (
              <Button
                type="button"
                label="Fill fields from pin"
                icon="pi pi-refresh"
                size="small"
                text
                onClick={() => void reverseGeocode(pin, { fillParts: true })}
              />
            )}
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
        </div>
      </form>
    </Dialog>
  );
}

/** Address search box using Google's Place Autocomplete element (Places API (New)), limited to Sri Lanka. */
function PlaceSearch({ onPick, bias }: { onPick: (at: LatLng, place: google.maps.places.Place) => void; bias: LatLng | null }) {
  const places = useMapsLibrary("places");
  const host = useRef<HTMLDivElement>(null);
  const element = useRef<google.maps.places.PlaceAutocompleteElement | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;

  useEffect(() => {
    if (!places || !host.current) return;
    const el = new places.PlaceAutocompleteElement({ includedRegionCodes: ["lk"] });
    el.className = "location-search";
    el.setAttribute("placeholder", "Search an address or place in Sri Lanka");
    const onSelect = async (event: Event) => {
      const { placePrediction } = event as google.maps.places.PlacePredictionSelectEvent;
      const place = placePrediction.toPlace();
      await place.fetchFields({ fields: ["formattedAddress", "location", "id", "displayName", "addressComponents"] });
      if (place.location) pick.current(place.location.toJSON(), place);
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

  return <div ref={host} className="flex-1" style={{ minWidth: "12rem" }} aria-label="Search an address" />;
}
