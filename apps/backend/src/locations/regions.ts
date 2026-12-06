import { CITIES, type City, DISTRICTS, type District, PROVINCES, type Province } from "./data/sri-lanka-regions.js";

/** Sri Lanka's bounding box (with a small margin), used to keep saved pins inside the country. */
export const SRI_LANKA_BOUNDS = { minLat: 5.7, maxLat: 10.1, minLng: 79.4, maxLng: 82.1 } as const;
export const COUNTRY = "Sri Lanka";

const key = (s: string) => s.trim().toLowerCase();
const provinceByName = new Map(PROVINCES.map((p) => [key(p.name), p]));
const provinceById = new Map(PROVINCES.map((p) => [p.id, p]));
const districtByName = new Map(DISTRICTS.map((d) => [key(d.name), d]));
const cityByNameInDistrict = new Map(CITIES.map((c) => [`${c.districtId}|${key(c.name)}`, c]));

export interface ResolvedAddress {
  province: Province;
  district: District;
  city: City;
}

/**
 * Checks a province / district / city triple against the dataset and returns the canonical records, or a message
 * saying what doesn't fit. Matching ignores case and surrounding spaces; callers store the canonical names.
 */
export function resolveRegion(input: { province: string; district: string; city: string }): ResolvedAddress | string {
  const province = provinceByName.get(key(input.province));
  if (!province) return `"${input.province}" isn't a province of Sri Lanka.`;
  const district = districtByName.get(key(input.district));
  if (!district) return `"${input.district}" isn't a district of Sri Lanka.`;
  if (district.provinceId !== province.id) {
    return `${district.name} district is in ${provinceById.get(district.provinceId)?.name} province, not ${province.name}.`;
  }
  const city = cityByNameInDistrict.get(`${district.id}|${key(input.city)}`);
  if (!city) return `${input.city.trim()} isn't a city in ${district.name} district.`;
  return { province, district, city };
}

/** The whole dataset, for the portal's dropdowns. */
export const SRI_LANKA_REGIONS = { country: COUNTRY, provinces: PROVINCES, districts: DISTRICTS, cities: CITIES };
