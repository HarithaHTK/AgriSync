import type { User } from "../generated/prisma/client.js";
import type { LocationsService } from "../locations/locations.service.js";
import { SRI_LANKA_REGIONS } from "../locations/regions.js";
import { districtCentroids, placesByDistrict, placesByPosition, type MapPlace } from "./map-places.js";

/** What weather / flood data is looked up for: the three views of the Insights → Weather map, or the whole country. */
export const MAP_VIEWS = ["mine", "traders", "market", "country"] as const;
export type MapView = (typeof MAP_VIEWS)[number];

const MAX_POINTS = 60;
const MAX_DISTRICTS = 30;

/** All 25 districts at the centre of their cities: the same for everyone, so worked out once. */
const COUNTRY_PLACES = districtCentroids(SRI_LANKA_REGIONS.districts, SRI_LANKA_REGIONS.cities);

/** The places to look weather / flood data up for in one view, worked out on the server from the caller's own data. */
export async function placesForView(locations: LocationsService, user: User, view: MapView): Promise<MapPlace[]> {
  if (view === "country") return COUNTRY_PLACES;
  if (view === "mine") {
    const rows = await locations.list(user);
    return placesByPosition(rows.map((l) => ({ latitude: l.latitude, longitude: l.longitude, label: l.name })), MAX_POINTS);
  }
  if (view === "traders") {
    const rows = await locations.listTraderLocations(user);
    return placesByPosition(rows.map((l) => ({ latitude: l.latitude, longitude: l.longitude, label: l.traderName })), MAX_POINTS);
  }
  return placesByDistrict(await locations.listMarketLocations(user), MAX_DISTRICTS);
}
