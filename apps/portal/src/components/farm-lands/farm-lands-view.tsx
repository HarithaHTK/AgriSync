"use client";

import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { formatLkr, type FarmLand, type LandRequest, type Product, type UserLocation } from "@/lib/types";
import { AudienceDialog, audienceLabel, capitalize, PRODUCE_HINTS } from "../market/audience-picker";
import { ConfirmDeleteDialog } from "../confirm-delete-dialog";
import { PLAN_STATUS_LABELS } from "../produce-plans/plan-utils";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { LandAcceptDialog } from "./land-accept-dialog";
import { LandDialog } from "./land-dialog";
import { formatArea, LAND_REQUEST_LABELS, LAND_REQUEST_SEVERITY, LAND_STATUS_LABELS, LAND_STATUS_SEVERITY } from "./land-utils";

type Modal =
  | { kind: "land"; land?: FarmLand }
  | { kind: "market"; land: FarmLand }
  | { kind: "delete"; land: FarmLand }
  | { kind: "accept"; request: LandRequest }
  | null;

const ROLE_LABEL = { BUYER: "buyer", SELLER: "seller", SUPPLIER: "supplier" } as const;

/**
 * The supplier's empty land: listed with what it suits, put on the market, and the requests others sent to grow a crop
 * on it. Accepting one plans the crop on the land (above, under Your crops), already sold.
 */
export function FarmLandsView({
  lands,
  requests,
  products,
  locations,
}: {
  lands: FarmLand[];
  requests: LandRequest[];
  products: Product[];
  locations: UserLocation[];
}) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const pending = requests.filter((r) => r.status === "PENDING");

  function done(detail: string) {
    setModal(null);
    toast.current?.show({ severity: "success", summary: "Done", detail, life: 5000 });
    router.refresh();
  }
  function fail(errors: string[]) {
    toast.current?.show({ severity: "error", summary: "Couldn't do that", detail: errors.join(" "), life: 8000 });
  }

  async function takeOff(land: FarmLand) {
    setBusyId(land.id);
    const r = await apiRequest<FarmLand>("PATCH", `/api/farm-lands/${land.id}`, { status: "CLOSED" });
    setBusyId(null);
    if (r.ok) done(`${land.name} is off the market.${land.pendingRequests ? " Its pending requests were cancelled." : ""}`);
    else fail(r.errors);
  }

  async function reject(req: LandRequest) {
    setBusyId(req.id);
    const r = await apiRequest<LandRequest>("POST", `/api/land-requests/${req.id}/reject`, {});
    setBusyId(null);
    if (r.ok) done(`Rejected ${req.requester.firstName}'s request for ${req.product}.`);
    else fail(r.errors);
  }

  return (
    <>
      <Toast ref={toast} />
      <SectionCard
        className="mt-4"
        title={
          <>
            Your land{" "}
            {pending.length > 0 && (
              <Tag value={`${pending.length} request${pending.length === 1 ? "" : "s"} awaiting you`} severity="warning" rounded className="ml-2" />
            )}
          </>
        }
        actions={<Button type="button" label="List land" icon="pi pi-plus" outlined onClick={() => setModal({ kind: "land" })} />}
        flush
      >
        <p className="m-0 px-4 py-3 text-color-secondary line-height-3">
          Have land ready but no crop in mind? List it with what it suits and put it on the market. Buyers, sellers and other suppliers ask you
          to grow what they need; accepting a request adds that crop to Your crops above, already sold.
        </p>
        <DataTable value={lands} dataKey="id" className="app-table" emptyMessage="No land listed yet. Use “List land” to add a field you can grow on.">
          <Column
            header="Land"
            body={(l: FarmLand) => (
              <span className="flex flex-column gap-1">
                <span className="font-medium">{l.name}</span>
                <small className="text-color-secondary">
                  <i className="pi pi-map-marker text-xs mr-1" />
                  {l.location} · {formatArea(l)}
                </small>
                {(l.soilType || l.waterSource) && (
                  <small className="text-color-secondary">{[l.soilType && `Soil: ${l.soilType}`, l.waterSource && `Water: ${l.waterSource}`].filter(Boolean).join(" · ")}</small>
                )}
              </span>
            )}
          />
          <Column
            header="Suits"
            body={(l: FarmLand) =>
              l.suitableCrops.length ? (
                <span className="flex flex-wrap gap-1">
                  {l.suitableCrops.map((c) => (
                    <Tag key={c} value={c} severity="info" />
                  ))}
                </span>
              ) : (
                <span className="text-color-secondary">Anything</span>
              )
            }
          />
          <Column
            header="Free"
            body={(l: FarmLand) => (
              <span className="white-space-nowrap">
                {formatDue(l.availableFrom, true)}
                {l.availableUntil ? ` – ${formatDue(l.availableUntil, true)}` : " on"}
              </span>
            )}
          />
          <Column
            header="Status"
            body={(l: FarmLand) => (
              <span className="flex flex-column gap-1 align-items-start">
                <Tag value={LAND_STATUS_LABELS[l.status]} severity={LAND_STATUS_SEVERITY[l.status]} icon={l.status === "OPEN" ? "pi pi-megaphone" : undefined} />
                {l.status === "OPEN" && <small className="text-color-secondary">{capitalize(audienceLabel(l.visibleTo))} can request</small>}
                {l.plans.map((p) => (
                  <small key={p.id} className="text-color-secondary white-space-nowrap">
                    <i className="pi pi-sun text-xs mr-1" />
                    {p.product}: {PLAN_STATUS_LABELS[p.status].toLowerCase()}, harvest {formatDue(p.harvestFrom)}
                  </small>
                ))}
              </span>
            )}
          />
          <Column
            header={<span className="p-hidden-accessible">Actions</span>}
            align="right"
            body={(l: FarmLand) => (
              <div className="flex justify-content-end gap-1 flex-wrap">
                {l.status === "OPEN" ? (
                  <Button type="button" label="Take off" icon="pi pi-eye-slash" size="small" text loading={busyId === l.id} onClick={() => takeOff(l)} />
                ) : (
                  <Button type="button" label="Put on market" icon="pi pi-megaphone" size="small" outlined onClick={() => setModal({ kind: "market", land: l })} />
                )}
                <Button
                  type="button"
                  icon="pi pi-pencil"
                  rounded
                  text
                  aria-label={`Edit ${l.name}`}
                  tooltip="Edit"
                  tooltipOptions={{ position: "top" }}
                  onClick={() => setModal({ kind: "land", land: l })}
                />
                <Button
                  type="button"
                  icon="pi pi-trash"
                  rounded
                  text
                  severity="danger"
                  aria-label={`Delete ${l.name}`}
                  tooltip="Delete"
                  tooltipOptions={{ position: "top" }}
                  onClick={() => setModal({ kind: "delete", land: l })}
                />
              </div>
            )}
          />
        </DataTable>
      </SectionCard>

      {requests.length > 0 && (
        <SectionCard className="mt-4" title="Requests for your land" flush>
          <DataTable value={requests} dataKey="id" className="app-table" paginator={requests.length > 10} rows={10}>
            <Column
              header="Crop"
              body={(r: LandRequest) => (
                <span className="flex flex-column gap-1">
                  <span className="font-medium">{r.product}</span>
                  <small className="text-color-secondary">on {r.landName}</small>
                  {r.notes && <small className="text-color-secondary">“{r.notes}”</small>}
                </span>
              )}
            />
            <Column
              header="From"
              body={(r: LandRequest) => (
                <span className="flex flex-column">
                  <span>
                    {r.requester.firstName} {r.requester.lastName}
                  </span>
                  <small className="text-color-secondary">{ROLE_LABEL[r.requesterRole]}</small>
                </span>
              )}
            />
            <Column
              header="Wants"
              body={(r: LandRequest) => (
                <span className="flex flex-column">
                  <span className="white-space-nowrap">
                    {formatQty(r.quantity)} {r.unit} · {formatLkr(r.unitPrice)} / {r.unit}
                  </span>
                  <small className="text-color-secondary">by {formatDue(r.neededBy, true)}</small>
                </span>
              )}
            />
            <Column
              header="Status"
              body={(r: LandRequest) => (
                <span className="flex flex-column gap-1 align-items-start">
                  <Tag value={LAND_REQUEST_LABELS[r.status]} severity={LAND_REQUEST_SEVERITY[r.status]} />
                  {r.planStatus && (
                    <small className="text-color-secondary">
                      Crop {PLAN_STATUS_LABELS[r.planStatus].toLowerCase()}
                      {r.harvestFrom ? `, harvest ${formatDue(r.harvestFrom)}` : ""}
                    </small>
                  )}
                  {r.planRisk && <Tag value={r.planRisk === "FAILED" ? "Crop failed" : "Harvest short"} severity="danger" icon="pi pi-exclamation-triangle" />}
                </span>
              )}
            />
            <Column
              header={<span className="p-hidden-accessible">Actions</span>}
              align="right"
              body={(r: LandRequest) =>
                r.status === "PENDING" ? (
                  <div className="flex justify-content-end gap-1">
                    <Button type="button" label="Accept" icon="pi pi-check" size="small" onClick={() => setModal({ kind: "accept", request: r })} />
                    <Button type="button" label="Reject" icon="pi pi-times" size="small" text severity="danger" loading={busyId === r.id} onClick={() => reject(r)} />
                  </div>
                ) : null
              }
            />
          </DataTable>
        </SectionCard>
      )}

      {modal?.kind === "land" && (
        <LandDialog
          land={modal.land}
          products={products}
          locations={locations}
          onClose={() => setModal(null)}
          onSaved={(l) => done(modal.land ? `Saved ${l.name}.` : `Listed ${l.name}. Put it on the market when you're ready for requests.`)}
        />
      )}
      {modal?.kind === "market" && (
        <AudienceDialog
          title={`Put ${modal.land.name} on the market`}
          initial={modal.land.visibleTo.length ? modal.land.visibleTo : ["BUYER", "SELLER", "SUPPLIER"]}
          hints={PRODUCE_HINTS}
          saveLabel="Put on market"
          droppable={[]}
          onSave={async (visibleTo) => {
            const r = await apiRequest<FarmLand>("PATCH", `/api/farm-lands/${modal.land.id}`, { status: "OPEN", visibleTo });
            return r.ok ? { ok: true } : { ok: false, errors: r.errors };
          }}
          onClose={() => setModal(null)}
          onSaved={(visibleTo) => done(`${modal.land.name} is on the market. ${capitalize(audienceLabel(visibleTo))} can ask you to grow a crop on it.`)}
        />
      )}
      {modal?.kind === "delete" && (
        <ConfirmDeleteDialog
          header={`Delete ${modal.land.name}?`}
          endpoint={`/api/farm-lands/${modal.land.id}`}
          summary={[
            { label: "Land", value: modal.land.name },
            { label: "Area", value: formatArea(modal.land) },
          ]}
          note="This can't be undone. Land someone has requested can't be deleted; take it off the market instead."
          onClose={() => setModal(null)}
          onDeleted={() => done(`Deleted ${modal.land.name}.`)}
        >
          {modal.land.name} will be removed from My produce and the market.
        </ConfirmDeleteDialog>
      )}
      {modal?.kind === "accept" && (
        <LandAcceptDialog
          request={modal.request}
          availableFrom={lands.find((l) => l.id === modal.request.landId)?.availableFrom ?? null}
          onClose={() => setModal(null)}
          onAccepted={(r) => done(`Accepted. ${r.product} is planned on ${r.landName} under Your crops, already sold to ${r.requester.firstName}.`)}
        />
      )}
    </>
  );
}
