"use client";

import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Chips } from "primereact/chips";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import { AREA_UNITS, type FarmLand, type Product, type UserLocation } from "@/lib/types";
import { fromIsoDate, toIsoDate } from "../consumption/period-dates";
import { FormErrors } from "../form-errors";

const AREA_OPTIONS = AREA_UNITS.map((u) => ({ label: u, value: u }));

/** List empty land (no `land`), or edit it. Saved as a draft; it goes on the market from the list. */
export function LandDialog({
  land,
  products,
  locations,
  onClose,
  onSaved,
}: {
  land?: FarmLand;
  products: Product[];
  locations: UserLocation[];
  onClose: () => void;
  onSaved: (l: FarmLand) => void;
}) {
  const [name, setName] = useState(land?.name ?? "");
  const [locationId, setLocationId] = useState<string | null>(land?.userLocationId ?? null);
  const [location, setLocation] = useState(land?.location ?? "");
  const [area, setArea] = useState<number | null>(land?.area ?? null);
  const [areaUnit, setAreaUnit] = useState(land?.areaUnit ?? "acre");
  const [soilType, setSoilType] = useState(land?.soilType ?? "");
  const [waterSource, setWaterSource] = useState(land?.waterSource ?? "");
  const [crops, setCrops] = useState<string[]>(land?.suitableCrops ?? []);
  const [from, setFrom] = useState<Date | null>(land ? fromIsoDate(land.availableFrom) : null);
  const [until, setUntil] = useState<Date | null>(land?.availableUntil ? fromIsoDate(land.availableUntil) : null);
  const [notes, setNotes] = useState(land?.notes ?? "");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "land-form";
  const suggestions = products.map((p) => p.name).filter((n) => !crops.some((c) => c.toLowerCase() === n.toLowerCase()));

  function pickLocation(id: string | null) {
    setLocationId(id);
    const loc = locations.find((l) => l.id === id);
    if (loc && !location.trim()) setLocation([loc.name, loc.district].filter(Boolean).join(", ").slice(0, 100));
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!name.trim()) problems.push("Name the land.");
    if (!location.trim()) problems.push("Enter where the land is.");
    if (!area || area <= 0) problems.push("Enter how big the land is.");
    if (!from) problems.push("Choose when the land is free to plant.");
    if (from && until && toIsoDate(until) < toIsoDate(from)) problems.push("Available until can't be before available from.");
    if (problems.length) return setErrors(problems);

    setBusy(true);
    setErrors([]);
    const body = {
      name: name.trim(),
      location: location.trim(),
      userLocationId: locationId,
      area,
      areaUnit,
      soilType: soilType.trim() || null,
      waterSource: waterSource.trim() || null,
      suitableCrops: crops,
      availableFrom: toIsoDate(from!),
      availableUntil: until ? toIsoDate(until) : null,
      notes: notes.trim() || null,
    };
    const result = land
      ? await apiRequest<FarmLand>("PATCH", `/api/farm-lands/${land.id}`, body)
      : await apiRequest<FarmLand>("POST", "/api/farm-lands", body);
    setBusy(false);
    if (result.ok) onSaved(result.data);
    else setErrors(result.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "40rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={land ? `Edit land · ${land.name}` : "List empty land"}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="submit" form={formId} label={busy ? "Saving…" : land ? "Save changes" : "Add land"} icon="pi pi-check" loading={busy} />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        {!land && (
          <p className="m-0 text-color-secondary line-height-3">
            Land you can grow on but haven&apos;t decided what for. Describe it and the crops it suits, then put it on the market: buyers,
            sellers and other suppliers ask you to grow what they need. Accepting a request plans that crop on the land, already sold.
          </p>
        )}
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="land-name">Name</label>
            <InputText id="land-name" value={name} maxLength={100} placeholder="e.g. North field" onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="col-6 sm:col-3 flex flex-column gap-2">
            <label htmlFor="land-area">Area</label>
            <InputNumber inputId="land-area" value={area} mode="decimal" maxFractionDigits={3} min={0} placeholder="0" onValueChange={(e) => setArea(e.value ?? null)} />
          </div>
          <div className="col-6 sm:col-3 flex flex-column gap-2">
            <label htmlFor="land-area-unit">Unit</label>
            <Dropdown inputId="land-area-unit" value={areaUnit} options={AREA_OPTIONS} onChange={(e) => setAreaUnit(e.value as string)} />
          </div>
          {locations.length > 0 && (
            <div className="col-12 sm:col-6 flex flex-column gap-2">
              <label htmlFor="land-saved-location">Saved location (optional)</label>
              <Dropdown
                inputId="land-saved-location"
                value={locationId}
                options={locations.map((l) => ({ label: l.name, value: l.id }))}
                onChange={(e) => pickLocation((e.value as string | null) ?? null)}
                showClear
                placeholder="Choose one"
              />
            </div>
          )}
          <div className={`col-12 ${locations.length ? "sm:col-6" : ""} flex flex-column gap-2`}>
            <label htmlFor="land-location">Where it is</label>
            <InputText id="land-location" value={location} maxLength={100} placeholder="e.g. Nuwara Eliya, lake road" onChange={(e) => setLocation(e.target.value)} />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="land-soil">Soil (optional)</label>
            <InputText id="land-soil" value={soilType} maxLength={100} placeholder="e.g. Loamy, well drained" onChange={(e) => setSoilType(e.target.value)} />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="land-water">Water (optional)</label>
            <InputText id="land-water" value={waterSource} maxLength={100} placeholder="e.g. Well, canal, rain" onChange={(e) => setWaterSource(e.target.value)} />
          </div>
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="land-crops">Crops you can grow here</label>
          <Chips
            inputId="land-crops"
            value={crops}
            onChange={(e) => setCrops(((e.value as string[] | null) ?? []).map((c) => c.trim()).filter(Boolean).slice(0, 30))}
            separator=","
            allowDuplicate={false}
            placeholder={crops.length ? "" : "Type a crop and press Enter"}
            className="w-full"
          />
          {suggestions.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {suggestions.slice(0, 12).map((s) => (
                <Button key={s} type="button" label={s} icon="pi pi-plus" size="small" text onClick={() => setCrops([...crops, s].slice(0, 30))} />
              ))}
            </div>
          )}
        </div>
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="land-from">Free to plant from</label>
            <Calendar inputId="land-from" value={from} onChange={(e) => setFrom((e.value as Date | null) ?? null)} dateFormat="dd M yy" showIcon readOnlyInput />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="land-until">Until (optional)</label>
            <Calendar
              inputId="land-until"
              value={until}
              onChange={(e) => setUntil((e.value as Date | null) ?? null)}
              dateFormat="dd M yy"
              showIcon
              showButtonBar
              readOnlyInput
              minDate={from ?? undefined}
            />
          </div>
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="land-notes">Notes (optional)</label>
          <InputTextarea id="land-notes" value={notes} rows={2} maxLength={500} autoResize placeholder="e.g. greenhouse, fenced, road access" onChange={(e) => setNotes(e.target.value)} />
        </div>
      </form>
    </Dialog>
  );
}
