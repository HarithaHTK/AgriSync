import type { UserLocation } from "@/lib/types";

/** Centre of Sri Lanka: where the map starts when there is nothing better to show. */
export const FALLBACK_CENTER: google.maps.LatLngLiteral = { lat: 7.8731, lng: 80.7718 };

export const toLatLng = (l: Pick<UserLocation, "latitude" | "longitude">): google.maps.LatLngLiteral => ({
  lat: l.latitude,
  lng: l.longitude,
});
