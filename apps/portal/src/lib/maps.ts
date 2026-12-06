import "server-only";

/**
 * Google Maps Platform settings from the root .env, read at runtime (restart the portal after changing them; no rebuild).
 * The key is a browser key (it is sent to the page by design); restrict it by HTTP referrer and API in GCP.
 * Advanced Markers need a Map ID; Google's DEMO_MAP_ID works for development.
 */
export function mapsConfig(): { apiKey: string | null; mapId: string } {
  return {
    apiKey: process.env.GOOGLE_MAPS_API_KEY?.trim() || null,
    mapId: process.env.GOOGLE_MAPS_MAP_ID?.trim() || "DEMO_MAP_ID",
  };
}
