"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { type Demand, type FarmLand, formatLkr, type LandRequest } from "@/lib/types";
import { PLAN_STATUS_LABELS } from "../produce-plans/plan-utils";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { LandRequestDialog } from "./land-request-dialog";
import { formatArea, LAND_REQUEST_LABELS, LAND_REQUEST_SEVERITY } from "./land-utils";

/**
 * The market's Land for crops tab: empty land farmers listed, with what it suits, and the viewer's requests to grow a
 * crop on it. An accepted request is a pre-harvest deal, followed under My requests.
 */
export function LandMarketView({
  lands,
  myRequests,
  viewer,
  demands,
  requestsHref,
}: {
  lands: FarmLand[];
  myRequests: LandRequest[];
  viewer: "BUYER" | "SELLER" | "SUPPLIER";
  demands: Demand[];
  requestsHref: string;
}) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [requesting, setRequesting] = useState<FarmLand | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function withdraw(r: LandRequest) {
    setBusyId(r.id);
    const res = await apiRequest<LandRequest>("POST", `/api/land-requests/${r.id}/withdraw`, {});
    setBusyId(null);
    if (res.ok) {
      toast.current?.show({ severity: "success", summary: "Withdrawn", detail: `Withdrew your request for ${r.product}.`, life: 5000 });
      router.refresh();
    } else toast.current?.show({ severity: "error", summary: "Couldn't withdraw", detail: res.errors.join(" "), life: 8000 });
  }

  return (
    <>
      <Toast ref={toast} />
      <p className="mt-0 mb-3 text-color-secondary line-height-3">
        Land farmers have ready but haven&apos;t planted yet. Ask one to grow what you need: if they accept, the crop is planned on that land
        and you have an accepted deal for its harvest, at your price.
      </p>
      {lands.length === 0 ? (
        <SectionCard title="Land for crops">
          <p className="m-0 text-color-secondary">No land on the market right now.</p>
        </SectionCard>
      ) : (
        <div className="grid">
          {lands.map((l) => {
            const mine = myRequests.filter((r) => r.landId === l.id && r.status === "PENDING").length;
            return (
              <div key={l.id} className="col-12 md:col-6 xl:col-4">
                <div className="surface-card border-1 surface-border border-round-lg p-3 h-full flex flex-column gap-2">
                  <div className="flex justify-content-between align-items-start gap-2">
                    <span className="flex flex-column gap-1">
                      <span className="font-semibold text-lg">{l.name}</span>
                      <small className="text-color-secondary">
                        <i className="pi pi-map-marker text-xs mr-1" />
                        {l.location}
                        {l.district && !l.location.includes(l.district) ? ` · ${l.district}` : ""}
                      </small>
                    </span>
                    <Tag value={formatArea(l)} severity="info" />
                  </div>
                  <small className="text-color-secondary">
                    Free from {formatDue(l.availableFrom, true)}
                    {l.availableUntil ? ` to ${formatDue(l.availableUntil, true)}` : ""} · {l.postedBy.firstName} {l.postedBy.lastName}
                  </small>
                  {(l.soilType || l.waterSource) && (
                    <small>{[l.soilType && `Soil: ${l.soilType}`, l.waterSource && `Water: ${l.waterSource}`].filter(Boolean).join(" · ")}</small>
                  )}
                  {l.suitableCrops.length > 0 && (
                    <span className="flex flex-wrap gap-1">
                      {l.suitableCrops.map((c) => (
                        <Tag key={c} value={c} severity="success" />
                      ))}
                    </span>
                  )}
                  {l.notes && <small className="text-color-secondary">{l.notes}</small>}
                  <div className="flex align-items-center justify-content-between gap-2 mt-auto pt-2">
                    <small className="text-color-secondary">{mine > 0 ? `You have ${mine} pending request${mine === 1 ? "" : "s"}` : " "}</small>
                    <Button type="button" label="Request a crop" icon="pi pi-send" size="small" onClick={() => setRequesting(l)} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {myRequests.length > 0 && (
        <SectionCard className="mt-4" title="Your requests for land" flush>
          <DataTable value={myRequests} dataKey="id" className="app-table" paginator={myRequests.length > 10} rows={10}>
            <Column
              header="Crop"
              body={(r: LandRequest) => (
                <span className="flex flex-column gap-1">
                  <span className="font-medium">{r.product}</span>
                  <small className="text-color-secondary">
                    on {r.landName} · {r.poster.firstName} {r.poster.lastName}
                  </small>
                </span>
              )}
            />
            <Column
              header="Asked for"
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
                  {r.rejectReason && <small className="text-color-secondary">“{r.rejectReason}”</small>}
                  {r.planStatus && (
                    <small className="text-color-secondary">
                      Crop {PLAN_STATUS_LABELS[r.planStatus].toLowerCase()}
                      {r.harvestFrom ? `, harvest from ${formatDue(r.harvestFrom)}` : ""}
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
                  <Button type="button" label="Withdraw" size="small" text severity="secondary" loading={busyId === r.id} onClick={() => withdraw(r)} />
                ) : r.status === "ACCEPTED" ? (
                  <Link href={requestsHref} className="text-sm no-underline white-space-nowrap">
                    See the deal
                  </Link>
                ) : null
              }
            />
          </DataTable>
        </SectionCard>
      )}

      {requesting && (
        <LandRequestDialog
          land={requesting}
          viewer={viewer}
          demands={demands}
          onClose={() => setRequesting(null)}
          onSent={(r) => {
            setRequesting(null);
            toast.current?.show({ severity: "success", summary: "Sent", detail: `Asked ${r.poster.firstName} to grow ${r.product} on ${r.landName}.`, life: 5000 });
            router.refresh();
          }}
        />
      )}
    </>
  );
}
