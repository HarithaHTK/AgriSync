"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { SelectButton } from "primereact/selectbutton";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useMemo, useRef, useState } from "react";
import { usePagination } from "@/lib/pagination";
import { formatLkr, type ProducePlan, type Product } from "@/lib/types";
import { audienceLabel, capitalize } from "../market/audience-picker";
import { ConfirmDeleteDialog } from "../confirm-delete-dialog";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { PlanDialog } from "./plan-dialog";
import { PlanMarketDialog } from "./plan-market-dialog";
import { PlanStatusDialog } from "./plan-status-dialog";
import {
  isGrowing,
  matchesFilter,
  openOffers,
  PLAN_FILTERS,
  PLAN_STATUS_ICONS,
  PLAN_STATUS_LABELS,
  PLAN_STATUS_SEVERITY,
  type PlanFilter,
} from "./plan-utils";

type Modal =
  | { kind: "plan"; plan?: ProducePlan }
  | { kind: "status"; plan: ProducePlan }
  | { kind: "market"; plan: ProducePlan }
  | { kind: "delete"; plan: ProducePlan }
  | null;

/** "Wed, 3 Mar 2027 – Sat, 20 Mar 2027", or just the first day. */
const harvestWindow = (p: ProducePlan) =>
  p.harvestUntil ? `${formatDue(p.harvestFrom, true)} – ${formatDue(p.harvestUntil, true)}` : formatDue(p.harvestFrom, true);

/**
 * A supplier's produce plans: what they expect to grow and when, and where each crop is. Plans can go on the market
 * before they're planted; while in the field they show under My stocks → Incoming; harvesting puts them into stock.
 */
export function ProducePlansView({ plans, products }: { plans: ProducePlan[]; products: Product[] }) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<PlanFilter>("ACTIVE");

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return plans
      .filter((p) => matchesFilter(p, filter) && (!q || [p.product, p.location ?? "", p.notes ?? "", p.statusNote ?? ""].some((s) => s.toLowerCase().includes(q))))
      .sort((a, b) => (isGrowing(a) && isGrowing(b) ? a.harvestFrom.localeCompare(b.harvestFrom) : 0));
  }, [plans, search, filter]);
  const paging = usePagination(visible.length, `${search.trim()}|${filter}`);
  const growing = plans.filter(isGrowing);
  const pending = plans.reduce((n, p) => n + p.offers.reduce((m, o) => m + o.pendingRequests, 0), 0);

  function done(detail: string) {
    setModal(null);
    toast.current?.show({ severity: "success", summary: "Done", detail, life: 5000 });
    router.refresh();
  }

  return (
    <>
      <Toast ref={toast} />
      <SectionCard
        title={
          <>
            Your crops{" "}
            {pending > 0 && <Tag value={`${pending} request${pending === 1 ? "" : "s"} awaiting you`} severity="warning" rounded className="ml-2" />}
          </>
        }
        actions={<Button type="button" label="Plan a crop" icon="pi pi-plus" onClick={() => setModal({ kind: "plan" })} />}
        flush
      >
        <p className="m-0 px-4 pt-3 text-color-secondary line-height-3">
          Plan what you expect to grow and when, and keep each crop&apos;s status up to date. Sell it on the market before you harvest, even
          before you plant. Crops in the field show under{" "}
          <Link href="/supplier/produce?tab=incoming" className="no-underline">
            My stocks → Incoming
          </Link>{" "}
          as your own produce; when you harvest one, it goes into your stock as a new lot.
          {growing.length > 0 && ` ${growing.length} in the field now.`}
        </p>
        <div className="flex flex-wrap align-items-center gap-2 px-4 py-3">
          <IconField iconPosition="left" className="flex-1" style={{ minWidth: "14rem" }}>
            <InputIcon className="pi pi-search" />
            <InputText value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search crops" aria-label="Search crops" className="w-full" />
          </IconField>
          <SelectButton value={filter} options={PLAN_FILTERS} allowEmpty={false} onChange={(e) => setFilter(e.value as PlanFilter)} aria-label="Filter by status" />
        </div>
        <DataTable
          value={visible}
          {...paging}
          dataKey="id"
          className="app-table"
          emptyMessage={plans.length ? "No crops match." : "No crops planned yet. Use “Plan a crop” to add what you expect to grow."}
        >
          <Column
            header="Crop"
            body={(p: ProducePlan) => (
              <span className="flex flex-column gap-1">
                <span className="font-medium">{p.product}</span>
                {p.location && (
                  <small className="text-color-secondary">
                    <i className="pi pi-map-marker text-xs mr-1" />
                    {p.location}
                  </small>
                )}
                {p.notes && <small className="text-color-secondary">{p.notes}</small>}
              </span>
            )}
          />
          <Column
            header="Quantity"
            body={(p: ProducePlan) =>
              p.status === "HARVESTED" && p.harvestedQuantity !== null ? (
                <span className="flex flex-column">
                  <strong className="white-space-nowrap">
                    {formatQty(p.harvestedQuantity)} {p.unit}
                  </strong>
                  <small className="text-color-secondary">expected {formatQty(p.expectedQuantity)}</small>
                </span>
              ) : (
                <span className="white-space-nowrap">
                  {formatQty(p.expectedQuantity)} {p.unit} <small className="text-color-secondary">expected</small>
                </span>
              )
            }
          />
          <Column
            header="Planting"
            body={(p: ProducePlan) => (p.plantingDate ? <span className="white-space-nowrap">{formatDue(p.plantingDate, true)}</span> : "—")}
          />
          <Column
            header="Harvest"
            body={(p: ProducePlan) =>
              p.harvestedAt ? (
                <span className="white-space-nowrap">{formatDue(p.harvestedAt, true)}</span>
              ) : (
                <span className="white-space-nowrap">{harvestWindow(p)}</span>
              )
            }
          />
          <Column
            header="Status"
            body={(p: ProducePlan) => (
              <span className="flex flex-column gap-1 align-items-start">
                <Tag value={PLAN_STATUS_LABELS[p.status]} icon={PLAN_STATUS_ICONS[p.status]} severity={PLAN_STATUS_SEVERITY[p.status]} />
                {p.statusNote && <small className="text-color-secondary">{p.statusNote}</small>}
                {p.risk && (
                  <Tag
                    value={p.risk === "FAILED" ? "Sold, crop failed" : "Harvest short of sales"}
                    icon="pi pi-exclamation-triangle"
                    severity="danger"
                    title={`${formatQty(p.committed)} ${p.unit} was sold before harvest. Cancel those orders or source elsewhere.`}
                  />
                )}
                {p.lot && (
                  <Link href="/supplier/produce?tab=in-stock" className="text-sm no-underline">
                    In stock as {p.lot.code}
                  </Link>
                )}
              </span>
            )}
          />
          <Column header="Market" body={(p: ProducePlan) => <MarketCell plan={p} />} />
          <Column
            header={<span className="p-hidden-accessible">Actions</span>}
            align="right"
            body={(p: ProducePlan) => (
              <div className="flex justify-content-end gap-1 flex-wrap">
                {p.status !== "HARVESTED" && (
                  <Button type="button" label="Update" icon="pi pi-sync" size="small" outlined onClick={() => setModal({ kind: "status", plan: p })} />
                )}
                {isGrowing(p) && openOffers(p).length === 0 && (
                  <Button type="button" label="Sell" icon="pi pi-megaphone" size="small" text onClick={() => setModal({ kind: "market", plan: p })} />
                )}
                {p.status !== "HARVESTED" && (
                  <Button
                    type="button"
                    icon="pi pi-pencil"
                    rounded
                    text
                    aria-label={`Edit ${p.product}`}
                    tooltip="Edit"
                    tooltipOptions={{ position: "top" }}
                    onClick={() => setModal({ kind: "plan", plan: p })}
                  />
                )}
                {p.status !== "HARVESTED" && (
                  <Button
                    type="button"
                    icon="pi pi-trash"
                    rounded
                    text
                    severity="danger"
                    aria-label={`Delete ${p.product}`}
                    tooltip="Delete"
                    tooltipOptions={{ position: "top" }}
                    onClick={() => setModal({ kind: "delete", plan: p })}
                  />
                )}
              </div>
            )}
          />
        </DataTable>
      </SectionCard>

      {modal?.kind === "plan" && (
        <PlanDialog
          plan={modal.plan}
          products={products}
          onClose={() => setModal(null)}
          onSaved={(p) => done(modal.plan ? `Saved ${p.product}.` : `Planned ${p.product}. It shows under My stocks → Incoming until you harvest it.`)}
        />
      )}
      {modal?.kind === "status" && (
        <PlanStatusDialog
          plan={modal.plan}
          onClose={() => setModal(null)}
          onSaved={(p) =>
            done(
              p.status === "HARVESTED" && p.lot
                ? `Harvested ${formatQty(p.harvestedQuantity ?? 0)} ${p.unit} of ${p.product}. It's in My stocks → In stock as ${p.lot.code}.`
                : `${p.product} is now ${PLAN_STATUS_LABELS[p.status].toLowerCase()}.`,
            )
          }
        />
      )}
      {modal?.kind === "market" && (
        <PlanMarketDialog
          plan={modal.plan}
          onClose={() => setModal(null)}
          onAdded={(o) => done(`${o.product} is now on the market. ${capitalize(audienceLabel(o.visibleTo))} can request it.`)}
        />
      )}
      {modal?.kind === "delete" && (
        <ConfirmDeleteDialog
          header={`Delete the plan for ${modal.plan.product}?`}
          endpoint={`/api/produce-plans/${modal.plan.id}`}
          summary={[
            { label: "Crop", value: modal.plan.product },
            { label: "Expected", value: `${formatQty(modal.plan.expectedQuantity)} ${modal.plan.unit}` },
            { label: "Sold before harvest", value: `${formatQty(modal.plan.committed)} ${modal.plan.unit}` },
            { label: "Harvest", value: harvestWindow(modal.plan) },
          ]}
          note={
            modal.plan.offers.length
              ? "This can't be undone. Its offers on the market are deleted too."
              : "This can't be undone."
          }
          onClose={() => setModal(null)}
          onDeleted={() => done(`Deleted the plan for ${modal.plan.product}.`)}
        >
          The plan for {modal.plan.product} will be removed from My produce and My stocks → Incoming.
        </ConfirmDeleteDialog>
      )}
    </>
  );
}

/** Where a plan is on the market: not yet, on it (with what's taken), or closed. */
function MarketCell({ plan }: { plan: ProducePlan }) {
  const open = openOffers(plan);
  if (open.length) {
    return (
      <span className="flex flex-column gap-1 align-items-start">
        {open.map((o) => (
          <span key={o.id} className="flex flex-column gap-1 align-items-start">
            <Tag value="On market" icon="pi pi-megaphone" severity="success" />
            <small className="text-color-secondary white-space-nowrap">
              {formatQty(o.available)} {plan.unit} left · {formatQty(o.taken)} taken · {formatLkr(o.unitPrice)} / {plan.unit}
            </small>
            {o.pendingRequests > 0 && (
              <Link href="/supplier/produce?tab=market" className="text-sm no-underline">
                {o.pendingRequests} request{o.pendingRequests === 1 ? "" : "s"} awaiting you
              </Link>
            )}
          </span>
        ))}
      </span>
    );
  }
  const taken = plan.offers.reduce((n, o) => n + o.taken, 0);
  if (plan.offers.length) {
    return (
      <span className="flex flex-column gap-1 align-items-start">
        <Tag value={plan.offers.some((o) => o.status === "DRAFT") ? "Draft" : "Closed"} severity="secondary" />
        {taken > 0 && (
          <small className="text-color-secondary">
            {formatQty(taken)} {plan.unit} sold
          </small>
        )}
      </span>
    );
  }
  return <span className="text-color-secondary">—</span>;
}
