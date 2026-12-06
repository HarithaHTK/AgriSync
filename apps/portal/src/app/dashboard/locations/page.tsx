import type { Metadata } from "next";
import { LocationsView } from "@/components/locations/locations-view";
import { PageHeader } from "@/components/page-header";
import { mapsConfig } from "@/lib/maps";
import { backendFetch, requireBuyer } from "@/lib/session";
import type { UserLocation } from "@/lib/types";

export const metadata: Metadata = { title: "Locations · AgriSync" };

/** The signed-in buyer's saved locations, opened from the avatar menu. */
export default async function BuyerLocationsPage() {
  await requireBuyer();
  const res = await backendFetch("/api/locations").catch(() => null);
  const locations = res?.ok ? ((await res.json()) as UserLocation[]) : null;
  return (
    <>
      <PageHeader title="Locations" subtitle="Places you work from, pinned on the map" />
      <LocationsView initial={locations} {...mapsConfig()} />
    </>
  );
}
