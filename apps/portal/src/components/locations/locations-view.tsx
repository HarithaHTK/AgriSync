"use client";

import { AdvancedMarker, APIProvider, Map, Pin, useMap } from "@vis.gl/react-google-maps";
import { Button } from "primereact/button";
import { Message } from "primereact/message";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { UserLocation } from "@/lib/types";
import { ConfirmDeleteDialog } from "../confirm-delete-dialog";
import { SectionCard } from "../section-card";
import { toLatLng } from "./geo";
import { LocationDialog } from "./location-dialog";

const OVERVIEW_MAP_ID = "locations-overview";

/**
 * Saved locations: the list (default first) on the left, scrolling on its own, and a fixed map of all of them on the right, with edit / make default / delete, and an Add button
 * that opens the map picker. Without a Maps API key the list, delete and make-default still work; adding and editing need the map.
 */
export function LocationsView({ initial, apiKey, mapId }: { initial: UserLocation[] | null; apiKey: string | null; mapId: string }) {
  const [locations, setLocations] = useState<UserLocation[]>(initial ?? []);
  const [loadError, setLoadError] = useState(initial === null);
  const [editing, setEditing] = useState<UserLocation | "new" | null>(null);
  const [deleting, setDeleting] = useState<UserLocation | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const toast = useRef<Toast>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // A pin clicked on the map scrolls its row into view inside the list (the page itself doesn't move).
  useEffect(() => {
    if (!selected) return;
    listRef.current?.querySelector(`[data-location-id="${selected}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selected]);
  const notify = (detail: string) => toast.current?.show({ severity: "success", summary: "Saved", detail, life: 3000 });

  async function reload() {
    const res = await apiRequest<UserLocation[]>("GET", "/api/locations");
    if (res.ok) {
      setLocations(res.data);
      setLoadError(false);
    } else setLoadError(true);
  }

  async function makeDefault(l: UserLocation) {
    const res = await apiRequest("PATCH", `/api/locations/${l.id}`, { isDefault: true });
    if (res.ok) {
      notify(`${l.name} is now your default location.`);
      await reload();
    } else toast.current?.show({ severity: "error", summary: "Couldn't update", detail: res.errors.join(" "), life: 5000 });
  }

  const content = (
    <div className="flex flex-column gap-4">
      <Toast ref={toast} />
      {!apiKey && (
        <Message
          severity="warn"
          className="w-full justify-content-start"
          text="Google Maps isn't set up yet: add GOOGLE_MAPS_API_KEY to the .env file. You can still see, delete and choose the default among your saved locations."
        />
      )}
      {loadError && <Message severity="error" className="w-full justify-content-start" text="Couldn't load your locations. Refresh to try again." />}

      <SectionCard
        title={`Your locations${locations.length ? ` (${locations.length})` : ""}`}
        actions={<Button label="Add location" icon="pi pi-plus" size="small" onClick={() => setEditing("new")} disabled={!apiKey} />}
      >
        {locations.length === 0 ? (
          <div className="flex flex-column align-items-center text-center gap-2 py-5">
            <i className="pi pi-map-marker text-4xl text-color-secondary" aria-hidden />
            <span className="font-medium">No saved locations yet</span>
            <small className="text-color-secondary">Add your farm, shop or warehouse. The first one you add becomes your default.</small>
          </div>
        ) : (
          // List on the left scrolls on its own; the map on the right stays where it is.
          <div className={`location-split ${apiKey ? "" : "location-split-no-map"}`}>
            <div ref={listRef} className="location-list">
              <ul className="list-none m-0 p-0 flex flex-column gap-2" aria-label="Saved locations">
                {locations.map((l) => (
                  <li key={l.id} data-location-id={l.id} className={`location-row flex flex-wrap align-items-center gap-3 ${selected === l.id ? "location-row-selected" : ""}`}>
                    <button type="button" className="location-row-main flex align-items-start gap-3 flex-1 min-w-0 text-left" onClick={() => setSelected(l.id)}>
                      <i className={`pi pi-map-marker mt-1 ${l.isDefault ? "text-primary" : "text-color-secondary"}`} aria-hidden />
                      <span className="flex flex-column gap-1 min-w-0">
                        <span className="flex align-items-center gap-2 font-medium">
                          {l.name}
                          {l.isDefault && <Tag value="Default" severity="success" rounded className="text-xs" />}
                        </span>
                        <small className="line-height-3">{l.address}</small>
                        {l.city && (
                          <small className="text-color-secondary">
                            {[l.city, `${l.district} District`, `${l.province} Province`].join(" · ")}
                          </small>
                        )}
                      </span>
                    </button>
                    <div className="flex align-items-center gap-1">
                      {!l.isDefault && (
                        <Button icon="pi pi-star" text rounded severity="secondary" aria-label={`Make ${l.name} the default`} tooltip="Make default" tooltipOptions={{ position: "top" }} onClick={() => makeDefault(l)} />
                      )}
                      <Button icon="pi pi-pencil" text rounded severity="secondary" aria-label={`Edit ${l.name}`} tooltip="Edit" tooltipOptions={{ position: "top" }} onClick={() => setEditing(l)} disabled={!apiKey} />
                      <Button icon="pi pi-trash" text rounded severity="danger" aria-label={`Delete ${l.name}`} tooltip="Delete" tooltipOptions={{ position: "top" }} onClick={() => setDeleting(l)} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            {apiKey && (
              <div className="location-map location-map-overview">
                <Map
                  id={OVERVIEW_MAP_ID}
                  mapId={mapId}
                  defaultCenter={toLatLng(locations[0])}
                  defaultZoom={locations.length > 1 ? 8 : 13}
                  gestureHandling="cooperative"
                  disableDefaultUI
                  zoomControl
                  fullscreenControl
                >
                  {locations.map((l) => (
                    <AdvancedMarker key={l.id} position={toLatLng(l)} title={l.name} onClick={() => setSelected(l.id)} zIndex={selected === l.id ? 2 : l.isDefault ? 1 : 0}>
                      <Pin
                        background={selected === l.id ? "#2b7fff" : l.isDefault ? "#00a63e" : undefined}
                        borderColor={selected === l.id ? "#2b7fff" : l.isDefault ? "#016630" : undefined}
                        glyphColor="#fff"
                        scale={selected === l.id ? 1.2 : 1}
                      />
                    </AdvancedMarker>
                  ))}
                  <FitToLocations locations={locations} selected={selected} />
                </Map>
              </div>
            )}
          </div>
        )}
      </SectionCard>

      {editing && apiKey && (
        <LocationDialog
          location={editing === "new" ? undefined : editing}
          mapId={mapId}
          startAt={locations.find((l) => l.isDefault)}
          onClose={() => setEditing(null)}
          onSaved={async (saved) => {
            setEditing(null);
            setSelected(saved.id);
            notify(editing === "new" ? `${saved.name} was added.` : `${saved.name} was updated.`);
            await reload();
          }}
        />
      )}

      {deleting && (
        <ConfirmDeleteDialog
          header="Delete location"
          endpoint={`/api/locations/${deleting.id}`}
          summary={[
            { label: "Name", value: deleting.name },
            { label: "Address", value: deleting.address },
          ]}
          note={deleting.isDefault && locations.length > 1 ? "This is your default; your oldest other location becomes the default. This can't be undone." : undefined}
          onClose={() => setDeleting(null)}
          onDeleted={async () => {
            setDeleting(null);
            await reload();
          }}
        >
          Delete <strong>{deleting.name}</strong>?
        </ConfirmDeleteDialog>
      )}
    </div>
  );

  return apiKey ? <APIProvider apiKey={apiKey}>{content}</APIProvider> : content;
}

/** Fits the overview map to all pins when the list changes, and pans to one when it's selected. */
function FitToLocations({ locations, selected }: { locations: UserLocation[]; selected: string | null }) {
  const map = useMap(OVERVIEW_MAP_ID);
  const key = locations.map((l) => `${l.id}:${l.latitude}:${l.longitude}`).join("|");
  useEffect(() => {
    if (!map || locations.length < 2) return;
    const bounds = new google.maps.LatLngBounds();
    locations.forEach((l) => bounds.extend(toLatLng(l)));
    map.fitBounds(bounds, 48);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refit only when the pins change
  }, [map, key]);
  useEffect(() => {
    const l = locations.find((x) => x.id === selected);
    if (map && l) {
      map.panTo(toLatLng(l));
      if ((map.getZoom() ?? 0) < 13) map.setZoom(13);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follow the selection only
  }, [map, selected]);
  return null;
}
