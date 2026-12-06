import type { Metadata } from "next";
import { WeatherMapView } from "@/components/insights/weather-map-view";
import { InsightsBrief } from "@/components/insights/insights-brief";
import { PageHeader } from "@/components/page-header";
import { mapsConfig } from "@/lib/maps";
import { LOCATIONS_HREF } from "@/lib/nav";
import { backendFetch, requireSupplier } from "@/lib/session";
import type { UserLocation } from "@/lib/types";

export const metadata: Metadata = { title: "Weather · AgriSync" };

/** Sri Lanka map of your locations, your traders' locations, or the whole market's (buyers and sellers, no names). */
export default async function SupplierWeatherInsightsPage() {
  const session = await requireSupplier();
  const res = await backendFetch("/api/locations").catch(() => null);
  const locations = res?.ok ? ((await res.json()) as UserLocation[]) : null;

  return (
    <>
      <PageHeader
        title="Weather"
        subtitle="Your locations, your traders' and the whole market's, on the map of Sri Lanka"
        breadcrumbs={[{ label: "Dashboard", href: "/supplier" }, { label: "Weather" }]}
      />
      <InsightsBrief tab="weather" />
      <WeatherMapView initial={locations} locationsHref={LOCATIONS_HREF[session.user.role]} {...mapsConfig()} />
    </>
  );
}
