"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable, type DataTableExpandedRows } from "primereact/datatable";
import { Dropdown } from "primereact/dropdown";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { Dialog } from "primereact/dialog";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useMemo, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { usePagination } from "@/lib/pagination";
import {
  CONSUMPTION_PERIODS,
  type ConsumptionPeriod,
  type Demand,
  type DemandStatus,
  type FeedPost,
  formatLkr,
  type OfferRequest,
  PERIOD_LABELS,
  type Product,
  type Trader,
  type Supply,
  type SupplyRequest,
  type SupplyStatus,
} from "@/lib/types";
import { formatPeriod } from "../consumption/period-dates";
import { ConfirmDeleteDialog } from "../confirm-delete-dialog";
import { SectionCard } from "../section-card";
import { OfferRequestsTable } from "../offers/market-view";
import { DemandDialog } from "./demand-dialog";
import {
  formatDue,
  formatQty,
  remainingOf,
  STATUS_LABELS,
  STATUS_SEVERITY,
  statusOf,
  SUPPLY_STATUS_LABELS,
  SUPPLY_STATUS_SEVERITY,
  SUPPLY_STATUSES,
} from "./demand-utils";
import { MarkSuppliedDialog } from "./mark-supplied-dialog";
import { Progress } from "./progress";
import { AudienceDialog, audienceLabel, capitalize } from "../market/audience-picker";
import { PublishPostDialog } from "./publish-post-dialog";
import { RequestTable } from "./request-table";
import { ReviewRequestDialog } from "./review-request-dialog";
import { SupplyDialog } from "./supply-dialog";

const ALL = "__all";
const TABS = ["DEMAND", "SUPPLY", "REQUESTS"] as const;
type Tab = (typeof TABS)[number];
const TAB_HINTS: Record<Tab, string> = {
  DEMAND:
    "Add how much of a product you need each day, week or month. Weekly and monthly demands can be supplied all at once, or split into portions needed by set days.",
  SUPPLY:
    "Every demand with the supplies you expect for it. A new supply is Pending; change its status to Agreed, Supplied or Cancelled from the list. Marking it Supplied adds a consumption record and logs the price. Several suppliers can share a demand or portion.",
  REQUESTS:
    "Offers sellers sent from your market posts, by demand and portion. Nothing reaches your supplies until you accept: an accepted request is added to the Supply tab as a Pending supply from that seller.",
};

const PERIOD_FILTER = [{ label: "All periods", value: ALL }, ...CONSUMPTION_PERIODS.map((p) => ({ label: PERIOD_LABELS[p], value: p }))];
const STATUS_FILTER = [
  { label: "Any status", value: ALL },
  ...(Object.keys(STATUS_LABELS) as DemandStatus[]).map((s) => ({ label: STATUS_LABELS[s], value: s })),
];

type Modal =
  | { kind: "demand"; demand?: Demand }
  | { kind: "deleteDemand"; demand: Demand }
  | { kind: "supply"; demand: Demand; supply?: Supply }
  | { kind: "deleteSupply"; demand: Demand; supply: Supply }
  | { kind: "markSupplied"; supply: Supply }
  | { kind: "unsupply"; supply: Supply; status: SupplyStatus }
  | { kind: "publish"; demand: Demand }
  | { kind: "removePost"; post: FeedPost }
  | { kind: "audience"; post: FeedPost }
  | { kind: "reviewRequest"; request: SupplyRequest; demand: Demand; mode: "accept" | "reject" }
  | null;

const qtyWithUnit = (n: number, unit: string) => `${formatQty(n)} ${unit}`;

/** Demand and Supply tabs over the same demands. Rows come from the server page; after a change we router.refresh(). */
export function SupplyDemandView({
  demands,
  supplies,
  products,
  posts,
  requests,
  suppliers,
  buyerName,
  sentRequests = [],
}: {
  /** Requests the buyer sent on others' stock and produce in the Market, for their demands. */
  sentRequests?: OfferRequest[];
  demands: Demand[];
  supplies: Supply[];
  products: Product[];
  /** The buyer's feed posts, to show which demands are published. */
  posts: FeedPost[];
  /** Sellers' and suppliers' requests on the buyer's demands. */
  requests: SupplyRequest[];
  /** The buyer's Suppliers list, offered when adding a supply. */
  /** Saved traders, `id` = their entry id (what a supply links to). */
  suppliers: Trader[];
  buyerName: string;
}) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const sentPending = sentRequests.filter((r) => r.status === "PENDING").length;
  const [modal, setModal] = useState<Modal>(null);
  const [tab, setTab] = useState<Tab>("DEMAND");
  const [search, setSearch] = useState("");
  const [periodFilter, setPeriodFilter] = useState<string>(ALL);
  const [statusFilter, setStatusFilter] = useState<string>(ALL);

  function done(message: string) {
    setModal(null);
    toast.current?.show({ severity: "success", summary: "Done", detail: message, life: 4000 });
    router.refresh();
  }

  /** Pending/Agreed/Cancelled change straight away; Supplied asks for the day and price; leaving Supplied asks first. */
  async function changeStatus(supply: Supply, status: SupplyStatus) {
    if (status === supply.status) return;
    if (status === "SUPPLIED") return setModal({ kind: "markSupplied", supply });
    if (supply.status === "SUPPLIED") return setModal({ kind: "unsupply", supply, status });
    const result = await apiRequest<Supply>("PATCH", `/api/supplies/${supply.id}/status`, { status });
    if (!result.ok) {
      toast.current?.show({ severity: "error", summary: "Couldn't change the status", detail: result.errors.join(" "), life: 6000 });
      return;
    }
    done(`${supply.supplierName}'s supply is now ${SUPPLY_STATUS_LABELS[status].toLowerCase()}.`);
  }


  const suppliesByDemand = useMemo(() => {
    const map = new Map<string, Supply[]>();
    for (const s of supplies) map.set(s.demandId, [...(map.get(s.demandId) ?? []), s]);
    return map;
  }, [supplies]);

  const requestsByDemand = useMemo(() => {
    const map = new Map<string, SupplyRequest[]>();
    for (const r of requests) if (r.demandId) map.set(r.demandId, [...(map.get(r.demandId) ?? []), r]);
    return map;
  }, [requests]);
  const pendingRequests = requests.filter((r) => r.status === "PENDING" && r.demandId).length;

  const postsByDemand = useMemo(() => new Map(posts.filter((p) => p.demandId).map((p) => [p.demandId!, p])), [posts]);

  const supplierNames = useMemo(
    () => [...new Set(supplies.map((s) => s.supplierName))].sort((a, b) => a.localeCompare(b)),
    [supplies],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return demands.filter(
      (d) =>
        (periodFilter === ALL || d.period === periodFilter) &&
        (statusFilter === ALL || d.status === statusFilter) &&
        (!q ||
          d.product.toLowerCase().includes(q) ||
          (d.category ?? "").toLowerCase().includes(q) ||
          (suppliesByDemand.get(d.id) ?? []).some((s) => s.supplierName.toLowerCase().includes(q)) ||
          (requestsByDemand.get(d.id) ?? []).some((r) => `${r.seller.firstName} ${r.seller.lastName}`.toLowerCase().includes(q))),
    );
  }, [demands, search, periodFilter, statusFilter, suppliesByDemand, requestsByDemand]);
  const filterKey = [search.trim(), periodFilter, statusFilter].join("|");
  const emptyMessage = demands.length ? "No demands match your filters." : "No demands yet. Use “Add demand” to add one.";

  return (
    <>
      <Toast ref={toast} />
      <SectionCard
        title="Supply & demand"
        actions={<Button type="button" label="Add demand" icon="pi pi-plus" onClick={() => setModal({ kind: "demand" })} />}
        flush
      >
        <TabView activeIndex={TABS.indexOf(tab)} onTabChange={(e) => setTab(TABS[e.index])} className="app-tabs" renderActiveOnly>
          <TabPanel header={<TabHeader label="Demand" count={demands.length} />} />
          <TabPanel header={<TabHeader label="Supply" count={supplies.length} />} />
          <TabPanel header={<TabHeader label="Requests" count={pendingRequests} highlight={pendingRequests > 0} />} />
        </TabView>
        <p className="text-color-secondary m-0 px-4 pt-3 line-height-3">{TAB_HINTS[tab]}</p>
        <div className="flex flex-wrap gap-2 px-4 py-3">
          <IconField iconPosition="left" className="flex-1" style={{ minWidth: "14rem" }}>
            <InputIcon className="pi pi-search" />
            <InputText
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                tab === "SUPPLY" ? "Search products or suppliers" : tab === "REQUESTS" ? "Search products or sellers" : "Search products or categories"
              }
              aria-label="Search"
              className="w-full"
            />
          </IconField>
          <Dropdown
            value={periodFilter}
            options={PERIOD_FILTER}
            onChange={(e) => setPeriodFilter(e.value as string)}
            aria-label="Filter by period"
            style={{ minWidth: "10rem" }}
          />
          <Dropdown
            value={statusFilter}
            options={STATUS_FILTER}
            onChange={(e) => setStatusFilter(e.value as string)}
            aria-label="Filter by status"
            style={{ minWidth: "11rem" }}
          />
        </div>
        {tab === "DEMAND" ? (
          <DemandTable
            demands={visible}
            filterKey={filterKey}
            emptyMessage={emptyMessage}
            onEdit={(d) => setModal({ kind: "demand", demand: d })}
            onDelete={(d) => setModal({ kind: "deleteDemand", demand: d })}
          />
        ) : tab === "REQUESTS" ? (
          <RequestTable
            demands={visible.filter((d) => requestsByDemand.has(d.id))}
            requestsByDemand={requestsByDemand}
            filterKey={filterKey}
            emptyMessage={
              requests.length
                ? "No requests match your filters."
                : posts.length
                  ? "No requests yet. Sellers can send one from your market posts."
                  : "No requests yet. Add a demand to the market from the Supply tab so sellers (and, if you share it, suppliers) can offer to supply it."
            }
            onReview={(request, demand, mode) => setModal({ kind: "reviewRequest", request, demand, mode })}
          />
        ) : (
          <SupplyTable
            demands={visible}
            suppliesByDemand={suppliesByDemand}
            postsByDemand={postsByDemand}
            filterKey={filterKey}
            emptyMessage={emptyMessage}
            onAdd={(d) => setModal({ kind: "supply", demand: d })}
            onEdit={(d, s) => setModal({ kind: "supply", demand: d, supply: s })}
            onDelete={(d, s) => setModal({ kind: "deleteSupply", demand: d, supply: s })}
            onStatus={changeStatus}
            onPublish={(d) => setModal({ kind: "publish", demand: d })}
            onRemovePost={(post) => setModal({ kind: "removePost", post })}
            onAudience={(post) => setModal({ kind: "audience", post })}
          />
        )}
      </SectionCard>
      {tab === "REQUESTS" && (
        <OfferRequestsTable
          requests={sentRequests}
          viewer="BUYER"
          title={
            <span>
              Requests you sent{" "}
              {sentPending > 0 && <Tag value={`${sentPending} awaiting review`} severity="warning" rounded className="ml-2" />}
            </span>
          }
          actions={
            <Link href="/dashboard/market?tab=buyers">
              <Button type="button" label="Browse market" icon="pi pi-shop" outlined size="small" />
            </Link>
          }
          emptyMessage="You haven't requested anyone's stock yet. Find stock or produce in the Market and choose “Request”."
          onChanged={done}
        />
      )}

      {modal?.kind === "demand" && (
        <DemandDialog
          demand={modal.demand}
          products={products}
          onClose={() => setModal(null)}
          onSaved={(d) =>
            done(`${modal.demand ? "Saved" : "Added"} the ${PERIOD_LABELS[d.period].toLowerCase()} demand for ${d.product} (${formatPeriod(d)}).`)
          }
        />
      )}
      {modal?.kind === "deleteDemand" && (
        <ConfirmDeleteDialog
          header="Delete this demand?"
          confirmLabel="Yes, delete demand"
          summary={[
            { label: "Product", value: modal.demand.product },
            { label: PERIOD_LABELS[modal.demand.period], value: formatPeriod(modal.demand) },
            { label: "Quantity", value: qtyWithUnit(modal.demand.quantity, modal.demand.unit) },
            { label: "Supplies", value: String(suppliesByDemand.get(modal.demand.id)?.length ?? 0) },
          ]}
          note="This can't be undone. Its portions and every supply recorded against it are deleted too."
          endpoint={`/api/demands/${modal.demand.id}`}
          onClose={() => setModal(null)}
          onDeleted={() => done(`Deleted the demand for ${modal.demand.product} (${formatPeriod(modal.demand)}).`)}
        >
          You&apos;re about to permanently remove this demand:
        </ConfirmDeleteDialog>
      )}
      {modal?.kind === "supply" && (
        <SupplyDialog
          demand={modal.demand}
          supply={modal.supply}
          supplierNames={supplierNames}
          suppliers={suppliers}
          onClose={() => setModal(null)}
          onSaved={(s) =>
            done(`${modal.supply ? "Saved" : "Added"} ${qtyWithUnit(s.quantity, s.unit)} of ${s.product} from ${s.supplierName}.`)
          }
        />
      )}
      {modal?.kind === "deleteSupply" && (
        <ConfirmDeleteDialog
          header="Delete this supply?"
          confirmLabel="Yes, delete supply"
          summary={[
            { label: "Product", value: modal.supply.product },
            { label: "Supplier", value: modal.supply.supplierName },
            { label: "Supplied on", value: formatDue(modal.supply.date, true) },
            { label: "Quantity", value: qtyWithUnit(modal.supply.quantity, modal.supply.unit) },
          ]}
          note={
            modal.supply.status === "SUPPLIED"
              ? "This can't be undone. The consumption record created when it was marked supplied is deleted too, and that day's price is worked out again."
              : "This can't be undone."
          }
          endpoint={`/api/supplies/${modal.supply.id}`}
          onClose={() => setModal(null)}
          onDeleted={() => done(`Deleted the supply from ${modal.supply.supplierName}.`)}
        >
          You&apos;re about to permanently remove this supply. The demand stays.
        </ConfirmDeleteDialog>
      )}
      {modal?.kind === "markSupplied" && (
        <MarkSuppliedDialog
          supply={modal.supply}
          onClose={() => setModal(null)}
          onSaved={(s) => done(`Marked ${s.supplierName}'s supply as supplied and added it to your consumption.`)}
        />
      )}
      {modal?.kind === "publish" && (
        <PublishPostDialog
          demand={modal.demand}
          supplies={suppliesByDemand.get(modal.demand.id) ?? []}
          buyerName={buyerName}
          onClose={() => setModal(null)}
          onPublished={(post) =>
            done(
              `Added the demand for ${modal.demand.product} to the market. ${capitalize(audienceLabel(post.visibleTo))} can see it now.`,
            )
          }
        />
      )}
      {modal?.kind === "audience" && (
        <AudienceDialog
          title={`Who sees ${modal.post.product}?`}
          initial={modal.post.visibleTo}
          onSave={(visibleTo) => apiRequest<FeedPost>("PATCH", `/api/feed/${modal.post.id}`, { visibleTo })}
          onClose={() => setModal(null)}
          onSaved={(visibleTo, dropped) =>
            done(
              `${capitalize(audienceLabel(visibleTo))} can now see your demand for ${modal.post.product}.` +
                (dropped.length ? ` Pending requests from ${audienceLabel(dropped)} on it were cancelled.` : ""),
            )
          }
        />
      )}
      {modal?.kind === "reviewRequest" && (
        <ReviewRequestDialog
          request={modal.request}
          demand={modal.demand}
          mode={modal.mode}
          onClose={() => setModal(null)}
          onDone={(r) =>
            done(
              r.status === "ACCEPTED"
                ? `Added ${r.seller.firstName} ${r.seller.lastName}'s ${qtyWithUnit(r.quantity, r.unit)} of ${r.product} to your supplies as Pending.`
                : `Rejected ${r.seller.firstName} ${r.seller.lastName}'s request for ${r.product}.`,
            )
          }
        />
      )}
      {modal?.kind === "removePost" && (
        <ConfirmDeleteDialog
          header="Remove this post from the market?"
          confirmLabel="Yes, remove post"
          summary={[
            { label: "Product", value: modal.post.product },
            { label: PERIOD_LABELS[modal.post.period], value: formatPeriod(modal.post) },
            { label: "Still needed", value: qtyWithUnit(modal.post.remaining, modal.post.unit) },
            { label: "Market status", value: modal.post.status === "OPEN" ? "Open" : "Closed" },
          ]}
          note="Nobody will see this post or its history any more, and pending requests on it are cancelled. Your demand and its supplies stay, and you can add it to the market again later."
          endpoint={`/api/feed/${modal.post.id}`}
          onClose={() => setModal(null)}
          onDeleted={() => done(`Removed ${modal.post.product} from the market.`)}
        >
          You&apos;re about to take this post off the market:
        </ConfirmDeleteDialog>
      )}
      {modal?.kind === "unsupply" && (
        <UnsupplyDialog
          supply={modal.supply}
          status={modal.status}
          onClose={() => setModal(null)}
          onSaved={(s) => done(`${s.supplierName}'s supply is now ${SUPPLY_STATUS_LABELS[s.status].toLowerCase()}; its consumption record was removed.`)}
        />
      )}
    </>
  );
}

function TabHeader({ label, count, highlight = false }: { label: string; count: number; highlight?: boolean }) {
  return (
    <span className="flex align-items-center gap-2">
      {label}
      <Tag value={String(count)} severity={highlight ? "warning" : "secondary"} rounded />
    </span>
  );
}

function PeriodCell({ d }: { d: { period: ConsumptionPeriod; periodStart: string; periodEnd: string } }) {
  return (
    <span className="flex flex-column gap-1">
      <span className="font-medium white-space-nowrap">{formatPeriod(d)}</span>
      <small className="text-color-secondary">{PERIOD_LABELS[d.period]}</small>
    </span>
  );
}

function ProductCell({ d }: { d: Demand }) {
  return (
    <span className="flex flex-column gap-1">
      <span className="font-medium">{d.product}</span>
      <small className="text-color-secondary">{d.category ?? "Uncategorized"}</small>
    </span>
  );
}

function StatusTag({ status }: { status: DemandStatus }) {
  return <Tag value={STATUS_LABELS[status]} severity={STATUS_SEVERITY[status]} />;
}

/** Coloured status picker: changing it updates the supply straight away (Supplied asks for the day and price). */
function StatusPicker({ supply, onChange }: { supply: Supply; onChange: (status: SupplyStatus) => void }) {
  const tag = (status: SupplyStatus) => <Tag value={SUPPLY_STATUS_LABELS[status]} severity={SUPPLY_STATUS_SEVERITY[status]} />;
  return (
    <span onClick={(e) => e.stopPropagation()}>
      <Dropdown
        value={supply.status}
        options={SUPPLY_STATUSES.map((s) => ({ label: SUPPLY_STATUS_LABELS[s], value: s }))}
        valueTemplate={() => tag(supply.status)}
        itemTemplate={(o: { value: SupplyStatus }) => tag(o.value)}
        onChange={(e) => onChange(e.value as SupplyStatus)}
        aria-label={`Status of the supply from ${supply.supplierName}`}
        className="p-inputtext-sm"
      />
    </span>
  );
}

/** Confirms moving a supply away from Supplied, which removes the consumption record it created. */
function UnsupplyDialog({
  supply,
  status,
  onClose,
  onSaved,
}: {
  supply: Supply;
  status: SupplyStatus;
  onClose: () => void;
  onSaved: (s: Supply) => void;
}) {
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    setErrors([]);
    const result = await apiRequest<Supply>("PATCH", `/api/supplies/${supply.id}/status`, { status });
    setBusy(false);
    if (result.ok) onSaved(result.data);
    else setErrors(result.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "30rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={`Change to ${SUPPLY_STATUS_LABELS[status].toLowerCase()}?`}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Keep as supplied" severity="secondary" outlined onClick={onClose} disabled={busy} autoFocus />
          <Button type="button" label={busy ? "Saving…" : `Yes, mark ${SUPPLY_STATUS_LABELS[status].toLowerCase()}`} onClick={confirm} loading={busy} />
        </div>
      }
    >
      <div className="flex flex-column gap-3">
        {errors.map((m) => (
          <small key={m} className="app-error-text">
            {m}
          </small>
        ))}
        <p className="m-0 line-height-3">
          {supply.supplierName}&apos;s supply of {qtyWithUnit(supply.quantity, supply.unit)} was marked supplied on{" "}
          {formatDue(supply.date, true)}. Changing it removes the consumption record it created, and that day&apos;s price for{" "}
          {supply.product} is worked out again.
        </p>
      </div>
    </Dialog>
  );
}

function RowButtons({ label, onEdit, onDelete }: { label: string; onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="flex justify-content-end gap-2">
      <Button
        type="button"
        icon="pi pi-pencil"
        rounded
        text
        aria-label={`Edit ${label}`}
        tooltip="Edit"
        tooltipOptions={{ position: "top" }}
        onClick={(e) => {
          e.stopPropagation();
          onEdit();
        }}
      />
      <Button
        type="button"
        icon="pi pi-trash"
        rounded
        text
        severity="danger"
        aria-label={`Delete ${label}`}
        tooltip="Delete"
        tooltipOptions={{ position: "top" }}
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
      />
    </div>
  );
}

function DemandTable({
  demands,
  filterKey,
  emptyMessage,
  onEdit,
  onDelete,
}: {
  demands: Demand[];
  filterKey: string;
  emptyMessage: string;
  onEdit: (d: Demand) => void;
  onDelete: (d: Demand) => void;
}) {
  const paging = usePagination(demands.length, filterKey);
  return (
    <DataTable value={demands} dataKey="id" size="small" className="app-table" emptyMessage={emptyMessage} {...paging}>
      <Column header="Period" body={(d: Demand) => <PeriodCell d={d} />} />
      <Column header="Product" body={(d: Demand) => <ProductCell d={d} />} />
      <Column header="Quantity" body={(d: Demand) => <strong className="white-space-nowrap">{qtyWithUnit(d.quantity, d.unit)}</strong>} />
      <Column
        header="Supplied"
        body={(d: Demand) =>
          d.fulfillment === "AT_ONCE" ? (
            <span>All at once</span>
          ) : (
            <span className="flex flex-column gap-1">
              <span>
                {d.portions.length} portion{d.portions.length === 1 ? "" : "s"}
              </span>
              <small className="text-color-secondary">
                {d.portions.map((p) => `${formatDue(p.dueDate)}: ${formatQty(p.quantity)}`).join(" · ")}
              </small>
            </span>
          )
        }
      />
      <Column header="Status" body={(d: Demand) => <StatusTag status={d.status} />} />
      <Column
        header={<span className="p-hidden-accessible">Actions</span>}
        align="right"
        body={(d: Demand) => <RowButtons label={`demand for ${d.product}`} onEdit={() => onEdit(d)} onDelete={() => onDelete(d)} />}
      />
    </DataTable>
  );
}

/** One expandable row per demand; expanding shows its portions and the supplies recorded against it. */
function SupplyTable({
  demands,
  suppliesByDemand,
  postsByDemand,
  filterKey,
  emptyMessage,
  onAdd,
  onEdit,
  onDelete,
  onStatus,
  onPublish,
  onRemovePost,
  onAudience,
}: {
  demands: Demand[];
  suppliesByDemand: Map<string, Supply[]>;
  postsByDemand: Map<string, FeedPost>;
  filterKey: string;
  emptyMessage: string;
  onAdd: (d: Demand) => void;
  onEdit: (d: Demand, s: Supply) => void;
  onDelete: (d: Demand, s: Supply) => void;
  onStatus: (s: Supply, status: SupplyStatus) => void;
  onPublish: (d: Demand) => void;
  onRemovePost: (post: FeedPost) => void;
  onAudience: (post: FeedPost) => void;
}) {
  const [expanded, setExpanded] = useState<DataTableExpandedRows>({});
  const paging = usePagination(demands.length, filterKey);
  const allExpanded = demands.length > 0 && demands.every((d) => expanded[d.id]);

  const toggle = (d: Demand) =>
    setExpanded((e) => {
      const next = { ...e };
      if (next[d.id]) delete next[d.id];
      else next[d.id] = true;
      return next;
    });

  return (
    <>
      {demands.length > 0 && (
        <div className="flex justify-content-end px-4 pb-2">
          <Button
            type="button"
            text
            size="small"
            icon={allExpanded ? "pi pi-angle-double-up" : "pi pi-angle-double-down"}
            label={allExpanded ? "Collapse all" : "Expand all"}
            onClick={() => setExpanded(allExpanded ? {} : Object.fromEntries(demands.map((d) => [d.id, true])))}
          />
        </div>
      )}
      <DataTable
        value={demands}
        dataKey="id"
        size="small"
        className="app-table app-period-table"
        emptyMessage={emptyMessage}
        {...paging}
        expandedRows={expanded}
        onRowToggle={(e) => setExpanded(e.data as DataTableExpandedRows)}
        onRowClick={(e) => toggle(e.data as Demand)}
        rowExpansionTemplate={(d: Demand) => (
          <SupplyDetail demand={d} supplies={suppliesByDemand.get(d.id) ?? []} onEdit={onEdit} onDelete={onDelete} onStatus={onStatus} />
        )}
      >
        <Column expander style={{ width: "3.5rem" }} />
        <Column header="Period" body={(d: Demand) => <PeriodCell d={d} />} />
        <Column header="Product" body={(d: Demand) => <ProductCell d={d} />} />
        <Column header="Supplies vs demand" body={(d: Demand) => <Progress d={d} />} />
        <Column
          header="Not arranged"
          body={(d: Demand) => {
            const left = remainingOf(d.quantity, d.committed);
            return left > 0 ? <span className="white-space-nowrap">{qtyWithUnit(left, d.unit)}</span> : <span className="text-color-secondary">—</span>;
          }}
        />
        <Column header="Status" body={(d: Demand) => <StatusTag status={d.status} />} />
        <Column
          header={<span className="p-hidden-accessible">Actions</span>}
          align="right"
          body={(d: Demand) => (
            <div className="flex justify-content-end align-items-center gap-2 flex-wrap">
              <FeedAction demand={d} post={postsByDemand.get(d.id)} onPublish={() => onPublish(d)} onRemove={onRemovePost} onAudience={onAudience} />
              <Button
                type="button"
                label="Add supply"
                icon="pi pi-plus"
                size="small"
                outlined
                onClick={(e) => {
                  e.stopPropagation();
                  onAdd(d);
                }}
              />
            </div>
          )}
        />
      </DataTable>
    </>
  );
}

/**
 * "Add to market" while suppliers haven't agreed to the whole quantity (pending supplies don't count);
 * once published, whether the post is open or closed and who sees it, a button to share it with suppliers (or
 * narrow it back to sellers), and one to remove it from the feed.
 */
function FeedAction({
  demand,
  post,
  onPublish,
  onRemove,
  onAudience,
}: {
  demand: Demand;
  post: FeedPost | undefined;
  onPublish: () => void;
  onRemove: (post: FeedPost) => void;
  onAudience: (post: FeedPost) => void;
}) {
  if (post) {
    return (
      <span className="flex align-items-center gap-1">
        {post.status === "OPEN" ? (
          <Tag
            value="On market"
            icon="pi pi-megaphone"
            severity="info"
            title="On the market; it updates as this demand changes."
          />
        ) : (
          <Tag value="Market post closed" icon="pi pi-lock" severity="secondary" title="It stays on the market, marked fulfilled." />
        )}
        {post.status === "OPEN" && (
          <Button
            type="button"
            icon="pi pi-users"
            rounded
            text
            aria-label={`Change who sees ${demand.product}`}
            tooltip="Change who sees it"
            tooltipOptions={{ position: "top" }}
            onClick={(e) => {
              e.stopPropagation();
              onAudience(post);
            }}
          />
        )}
        <Button
          type="button"
          icon="pi pi-eye-slash"
          rounded
          text
          severity="danger"
          aria-label={`Remove ${demand.product} from the market`}
          tooltip="Remove from market"
          tooltipOptions={{ position: "top" }}
          onClick={(e) => {
            e.stopPropagation();
            onRemove(post);
          }}
        />
      </span>
    );
  }
  if (remainingOf(demand.quantity, demand.supplied + demand.agreed) === 0) return null;
  return (
    <Button
      type="button"
      label="Add to market"
      icon="pi pi-megaphone"
      size="small"
      text
      onClick={(e) => {
        e.stopPropagation();
        onPublish();
      }}
    />
  );
}

function SupplyDetail({
  demand,
  supplies,
  onEdit,
  onDelete,
  onStatus,
}: {
  demand: Demand;
  supplies: Supply[];
  onEdit: (d: Demand, s: Supply) => void;
  onDelete: (d: Demand, s: Supply) => void;
  onStatus: (s: Supply, status: SupplyStatus) => void;
}) {
  /** A portion's supplies (not cancelled), e.g. "Lanka Agro 30 kg [Supplied] · Ceylon Farm 20 kg [Agreed]". */
  const suppliersOf = (portionId: string) => supplies.filter((s) => s.portionId === portionId && s.status !== "CANCELLED");

  return (
    <div className="app-period-detail flex flex-column gap-3">
      {demand.fulfillment === "PORTIONS" && (
        <DataTable value={demand.portions} dataKey="id" size="small" className="app-table" header="Portions">
          <Column header="Needed by" body={(p: Demand["portions"][number]) => formatDue(p.dueDate, true)} className="font-medium" />
          <Column header="Expected" body={(p: Demand["portions"][number]) => qtyWithUnit(p.quantity, demand.unit)} />
          <Column header="Supplied" body={(p: Demand["portions"][number]) => qtyWithUnit(p.supplied, demand.unit)} />
          <Column header="Arranged" body={(p: Demand["portions"][number]) => qtyWithUnit(p.committed, demand.unit)} />
          <Column
            header="Suppliers"
            body={(p: Demand["portions"][number]) => {
              const list = suppliersOf(p.id);
              return list.length ? (
                <span className="flex flex-column gap-1">
                  {list.map((x) => (
                    <span key={x.id} className="flex align-items-center gap-2 flex-wrap">
                      {x.supplierName} <span className="text-color-secondary">{qtyWithUnit(x.quantity, demand.unit)}</span>
                      <Tag value={SUPPLY_STATUS_LABELS[x.status]} severity={SUPPLY_STATUS_SEVERITY[x.status]} />
                    </span>
                  ))}
                </span>
              ) : (
                <span className="text-color-secondary">—</span>
              );
            }}
          />
          <Column
            header="Not arranged"
            body={(p: Demand["portions"][number]) => {
              const left = remainingOf(p.quantity, p.committed);
              return left > 0 ? qtyWithUnit(left, demand.unit) : <span className="text-color-secondary">—</span>;
            }}
          />
          <Column header="Status" body={(p: Demand["portions"][number]) => <StatusTag status={statusOf(p.quantity, p.supplied)} />} />
        </DataTable>
      )}
      <DataTable
        value={supplies}
        dataKey="id"
        size="small"
        className="app-table"
        header="Supplies"
        emptyMessage="No supplies yet. Use “Add supply” to add an expected delivery."
      >
        <Column
          header="Status"
          body={(s: Supply) => (
            <span className="flex flex-column gap-1 align-items-start">
              <StatusPicker supply={s} onChange={(status) => onStatus(s, status)} />
              {s.consumptionRecordId && <small className="text-color-secondary">In consumption</small>}
            </span>
          )}
        />
        <Column
          header="Date"
          body={(s: Supply) => (
            <span className="flex flex-column gap-1">
              <span className="font-medium white-space-nowrap">{formatDue(s.date, true)}</span>
              <small className="text-color-secondary">{s.status === "SUPPLIED" ? "Supplied" : "Expected"}</small>
            </span>
          )}
        />
        <Column
          header="Supplier"
          body={(s: Supply) => (
            <span className="flex flex-column gap-1 align-items-start">
              <span>{s.supplierName}</span>
              {s.requestId && <Tag value="Via market" icon="pi pi-megaphone" severity="info" className="text-xs" title="Accepted from the seller's request on your market post" />}
            </span>
          )}
        />
        <Column header="Quantity" body={(s: Supply) => <strong>{qtyWithUnit(s.quantity, s.unit)}</strong>} />
        <Column
          header="Unit price"
          body={(s: Supply) =>
            s.unitPrice === null ? (
              <span className="text-color-secondary">—</span>
            ) : (
              <span className="flex flex-column gap-1">
                <span>
                  {formatLkr(s.unitPrice)} <span className="text-color-secondary">/ {s.unit}</span>
                </span>
                <small className="text-color-secondary">Total {formatLkr(Math.round(s.unitPrice * s.quantity * 100) / 100)}</small>
              </span>
            )
          }
        />
        {demand.fulfillment === "PORTIONS" && (
          <Column
            header="Portion"
            body={(s: Supply) =>
              s.portionDueDate ? `Due ${formatDue(s.portionDueDate)}` : <Tag value="Choose a portion" severity="warning" />
            }
          />
        )}
        <Column
          header="Notes"
          body={(s: Supply) => (s.notes ? <span className="line-height-3">{s.notes}</span> : <span className="text-color-secondary">—</span>)}
        />
        <Column
          header={<span className="p-hidden-accessible">Actions</span>}
          align="right"
          body={(s: Supply) => (
            <RowButtons label={`supply from ${s.supplierName}`} onEdit={() => onEdit(demand, s)} onDelete={() => onDelete(demand, s)} />
          )}
        />
      </DataTable>
    </div>
  );
}
