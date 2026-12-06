"use client";

import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api";

export interface Province {
  id: number;
  name: string;
}
export interface District {
  id: number;
  provinceId: number;
  name: string;
}
export interface City {
  id: number;
  districtId: number;
  name: string;
  postcode: string | null;
  lat: number | null;
  lng: number | null;
}
export interface Regions {
  country: string;
  provinces: Province[];
  districts: District[];
  cities: City[];
}

/** The structured address the user edits. City / district / province hold the dataset's exact names ("" when unset). */
export interface AddressParts {
  addressLine1: string;
  addressLine2: string;
  city: string;
  district: string;
  province: string;
}

export const EMPTY_PARTS: AddressParts = { addressLine1: "", addressLine2: "", city: "", district: "", province: "" };

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\s+(province|district)$/, "")
    .replace(/[.,]/g, "")
    .replace(/\b0+(\d)/g, "$1") // "Colombo 03" = "Colombo 3"
    .replace(/\s+/g, " ")
    .trim();

/** Lookups over the Sri Lanka dataset: by name, and the province → district → city hierarchy. */
export class RegionIndex {
  readonly country: string;
  readonly provinces: Province[];
  readonly districts: District[];
  readonly cities: City[];
  private provinceById = new Map<number, Province>();
  private districtById = new Map<number, District>();
  private provinceByName = new Map<string, Province>();
  private districtByName = new Map<string, District>();
  private citiesByName = new Map<string, City[]>();

  constructor(r: Regions) {
    this.country = r.country;
    this.provinces = r.provinces;
    this.districts = r.districts;
    this.cities = r.cities;
    for (const p of r.provinces) {
      this.provinceById.set(p.id, p);
      this.provinceByName.set(norm(p.name), p);
    }
    for (const d of r.districts) {
      this.districtById.set(d.id, d);
      this.districtByName.set(norm(d.name), d);
    }
    for (const c of r.cities) {
      const k = norm(c.name);
      this.citiesByName.set(k, [...(this.citiesByName.get(k) ?? []), c]);
    }
  }

  province = (name: string) => (name ? this.provinceByName.get(norm(name)) : undefined);
  district = (name: string) => (name ? this.districtByName.get(norm(name)) : undefined);
  provinceOf = (d: District) => this.provinceById.get(d.provinceId)!;
  districtOf = (c: City) => this.districtById.get(c.districtId)!;
  districtsIn = (provinceName: string) => {
    const p = this.province(provinceName);
    return p ? this.districts.filter((d) => d.provinceId === p.id) : this.districts;
  };
  citiesIn = (districtName: string) => {
    const d = this.district(districtName);
    return d ? this.cities.filter((c) => c.districtId === d.id) : this.cities;
  };
  /** A city by name, inside `districtName` when given. Without a district it only matches a name that is unique. */
  city = (name: string, districtName?: string): City | undefined => {
    const all = name ? (this.citiesByName.get(norm(name)) ?? []) : [];
    const d = districtName ? this.district(districtName) : undefined;
    if (d) return all.find((c) => c.districtId === d.id);
    return all.length === 1 ? all[0] : undefined;
  };
  cityByPostcode = (postcode: string, districtName?: string) => {
    const d = districtName ? this.district(districtName) : undefined;
    return this.cities.find((c) => c.postcode === postcode && (!d || c.districtId === d.id));
  };
}

let cache: Promise<RegionIndex | null> | null = null;

/** Loads the Sri Lanka provinces / districts / cities once per page (the backend also lets the browser cache them). */
export function useSriLankaRegions(): { regions: RegionIndex | null; failed: boolean } {
  const [regions, setRegions] = useState<RegionIndex | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    cache ??= apiRequest<Regions>("GET", "/api/locations/regions").then((r) => (r.ok ? new RegionIndex(r.data) : null));
    cache.then((idx) => {
      if (!live) return;
      if (idx) setRegions(idx);
      else {
        cache = null; // let a later open retry
        setFailed(true);
      }
    });
    return () => {
      live = false;
    };
  }, []);
  return { regions, failed };
}

/** One address component, from either the Geocoder (snake_case) or Places (New) (camelCase). */
export interface AddressComponent {
  long: string;
  short: string;
  types: string[];
}
export const fromGeocoder = (c: google.maps.GeocoderAddressComponent[]): AddressComponent[] =>
  c.map((x) => ({ long: x.long_name, short: x.short_name, types: x.types }));
export const fromPlaces = (c: google.maps.places.AddressComponent[] | undefined): AddressComponent[] =>
  (c ?? []).map((x) => ({ long: x.longText ?? "", short: x.shortText ?? "", types: x.types }));

/**
 * Maps Google's address components onto our fields, matching city / district / province to the dataset:
 * province ← administrative_area_level_1, district ← administrative_area_level_2 (" Province" / " District" ignored),
 * city ← locality, postal_town or sublocality inside that district (else the postcode), and the district / province
 * are inferred upwards from whatever matched. Anything that doesn't match is left "" for the user to choose.
 */
export function matchGoogleAddress(components: AddressComponent[], formatted: string, idx: RegionIndex): AddressParts {
  const get = (type: string) => components.find((c) => c.types.includes(type))?.long ?? "";

  let district = idx.district(get("administrative_area_level_2"));
  let province = idx.province(get("administrative_area_level_1"));

  const cityCandidates = ["locality", "postal_town", "sublocality_level_1", "sublocality", "administrative_area_level_3", "neighborhood"]
    .map(get)
    .filter(Boolean);
  let city: City | undefined;
  for (const name of cityCandidates) {
    city = idx.city(name, district?.name);
    if (city) break;
  }
  const postcode = get("postal_code");
  if (!city && postcode) city = idx.cityByPostcode(postcode, district?.name);

  if (city) district = idx.districtOf(city);
  if (district) province = idx.provinceOf(district);

  const street = [get("street_number"), get("route")].filter(Boolean).join(" ");
  const named = get("premise") || get("point_of_interest") || get("establishment");
  // Otherwise the first part of the formatted address, unless it's a plus code or just a place name we already have.
  const known = new Set([city?.name, district?.name, province?.name, idx.country, ...cityCandidates].filter(Boolean).map((s) => norm(s!)));
  const first = (formatted.split(",")[0] ?? "").replace(/\b\d{5}\b/g, "").trim(); // drop a postcode ("Kandy 20000")
  const fallback = first && !first.includes("+") && !known.has(norm(first)) ? first : "";
  const addressLine1 = street || named || fallback;

  const area = get("sublocality_level_1") || get("sublocality") || get("neighborhood");
  const addressLine2 = area && norm(area) !== norm(city?.name ?? "") && !addressLine1.includes(area) ? area : "";

  return {
    addressLine1,
    addressLine2,
    city: city?.name ?? "",
    district: district?.name ?? "",
    province: province?.name ?? "",
  };
}

/** "Line 1, Line 2, City, District District, Sri Lanka": used as the formatted address when Google has none. */
export function buildAddress(p: AddressParts, country = "Sri Lanka"): string {
  return [p.addressLine1, p.addressLine2, p.city, p.district && `${p.district} District`, country]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(", ");
}

/** The text sent to the Geocoder when the user types the address, so the pin can follow it. */
export function geocodeQuery(p: AddressParts, country = "Sri Lanka"): string {
  return [p.addressLine1, p.addressLine2, p.city, p.district, p.province && `${p.province} Province`, country]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(", ");
}

/** Sri Lanka's bounding box (matches the backend's check). */
export const inSriLanka = (p: google.maps.LatLngLiteral) => p.lat >= 5.7 && p.lat <= 10.1 && p.lng >= 79.4 && p.lng <= 82.1;
