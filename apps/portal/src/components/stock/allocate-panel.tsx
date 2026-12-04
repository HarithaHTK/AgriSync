"use client";

import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { InputText } from "primereact/inputtext";
import { Message } from "primereact/message";
import { Tag } from "primereact/tag";
import { type FormEvent, useMemo, useState } from "react";
import { apiRequest } from "@/lib/api";
import Link from "next/link";
import type { AllocationDemand, AllocationLine, AllocationPlan, Product, ProductCategory, StockLot } from "@/lib/types";
import { PERIOD_LABELS } from "@/lib/types";
import { toIsoDate } from "../consumption/period-dates";
import { FormErrors } from "../form-errors";
import { SectionCard } from "../section-card";
import { formatDue, formatQty, SUPPLY_STATUS_LABELS, SUPPLY_STATUS_SEVERITY } from "../supply-demand/demand-utils";
import { audienceLabel } from "../market/audience-picker";
import { ShortageDemandDialog, type ShortageResult } from "./shortage-demand-dialog";
import { QUALITY_LABELS, QUALITY_SEVERITY, spareLabel } from "./stock-utils";

const ALL = "__all";
const UNCATEGORIZED = "__none";
/** Product option values: a product id, or `name:<product>` for stock on demands without a product. */
const NAME_PREFIX = "name:";

/**
 * Choose a product, the day it's needed (today, or later to plan ahead) and how much; the plan covers it from lots
 * that are checked and still within best-before on that day, smallest batch first, so big batches stay whole and
 * are easy to sell if not needed.
 */
export function AllocatePanel({
  products,
  categories,
  lots,
  onReleased,
  onNotify,
}: {
  products: Product[];
  categories: ProductCategory[];
  /** In-stock lots, to show how much of each product there is. */
  lots: StockLot[];
  /** After a release: what happened, and the saved release to show. */
  onReleased: (detail: string, allocationId: string | null) => void;
  /** Other outcomes (e.g. a demand added for a shortage). */
  onNotify: (result: ShortageResult) => void;
}) {
  const [category, setCategory] = useState<string>(ALL);
  const [product, setProduct] = useState<string | null>(null);
  const [quantity, setQuantity] = useState<number | null>(null);
  const [neededOn, setNeededOn] = useState<Date>(() => startOfToday());
  const [plan, setPlan] = useState<AllocationPlan | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState("");
  /** Why the last release attempt failed, shown in the confirm dialog. */
  const [releaseErrors, setReleaseErrors] = useState<string[]>([]);
  /** The shortage dialog, with the quantity it starts at (what's uncovered, or the whole shortfall). */
  const [shortageQty, setShortageQty] = useState<number | null>(null);
  /** Demands need one of the buyer's products; stock on demands without one is chosen by name. */
  const demandProductId = product && !product.startsWith(NAME_PREFIX) ? product : null;

  /** Stock per product option (product id or lower-cased name) and unit. */
  const stockOf = useMemo(() => {
    const m = new Map<string, { qty: number; unit: string }>();
    for (const l of lots) {
      if (l.state === "EXPIRED" || l.state === "AWAITING_INSPECTION") continue;
      const key = l.productId ?? NAME_PREFIX + l.product.toLowerCase();
      const cur = m.get(key) ?? { qty: 0, unit: l.unit };
      m.set(key, { qty: cur.qty + l.remaining, unit: cur.unit });
    }
    return m;
  }, [lots]);

  const categoryOptions = useMemo(
    () => [
      { label: "All categories", value: ALL },
      ...categories.map((c) => ({ label: c.name, value: c.id })),
      ...(products.some((p) => !p.category) ? [{ label: "Uncategorized", value: UNCATEGORIZED }] : []),
    ],
    [categories, products],
  );

  const productOptions = useMemo(() => {
    const label = (key: string, name: string) => {
      const s = stockOf.get(key);
      return s ? `${name} · ${formatQty(s.qty)} ${s.unit} usable` : name;
    };
    const inCategory = products.filter((p) =>
      category === ALL ? true : category === UNCATEGORIZED ? !p.category : p.category?.id === category,
    );
    const options = inCategory.map((p) => ({ label: label(p.id, p.name), value: p.id }));
    // Stock delivered on demands that had no product from the product list.
    if (category === ALL) {
      const named = new Map<string, string>();
      for (const l of lots) if (!l.productId) named.set(l.product.toLowerCase(), l.product);
      for (const [key, name] of named) {
        if (!products.some((p) => p.name.toLowerCase() === key)) options.push({ label: label(NAME_PREFIX + key, name), value: NAME_PREFIX + name });
      }
    }
    return options.sort((a, b) => a.label.localeCompare(b.label));
  }, [products, lots, category, stockOf]);

  const unit = plan?.unit ?? (product && !product.startsWith(NAME_PREFIX) ? products.find((p) => p.id === product)?.unit : undefined) ?? "";

  function body() {
    const date = toIsoDate(neededOn);
    return product!.startsWith(NAME_PREFIX)
      ? { product: product!.slice(NAME_PREFIX.length), quantity, date }
      : { productId: product, quantity, date };
  }

  async function check(e?: FormEvent<HTMLFormElement>) {
    e?.preventDefault();
    const problems: string[] = [];
    if (!product) problems.push("Choose a product.");
    if (!quantity || quantity <= 0) problems.push("Enter how much you need.");
    if (problems.length) return setErrors(problems);
    setErrors([]);
    setBusy(true);
    const result = await apiRequest<AllocationPlan>("POST", "/api/stock/allocate/preview", body());
    setBusy(false);
    if (result.ok) setPlan(result.data);
    else {
      setPlan(null);
      setErrors(result.errors);
    }
  }

  async function release() {
    if (!plan) return;
    setBusy(true);
    setReleaseErrors([]);
    const result = await apiRequest<AllocationPlan>("POST", "/api/stock/allocate", {
      ...body(),
      reason: reason.trim() || undefined,
      // Only a shortage the buyer has just confirmed may be released in part; otherwise the server refuses.
      allowPartial: plan.shortfall > 0,
    });
    setBusy(false);
    if (!result.ok) {
      // Stock may have changed since the check (e.g. it's short now): keep the dialog open, say why, refresh the plan.
      setReleaseErrors(result.errors);
      return;
    }
    setConfirming(false);
    const p = result.data;
    setPlan(null);
    setQuantity(null);
    setReason("");
    setNeededOn(startOfToday());
    onReleased(
      `${p.code ? `${p.code}: released` : "Released"} ${formatQty(p.covered)} ${p.unit ?? ""} of ${p.product} from ${p.lines.length} lot${p.lines.length === 1 ? "" : "s"}` +
        (p.shortfall > 0 ? `; ${formatQty(p.shortfall)} ${p.unit ?? ""} still short.` : "."),
      p.allocationId,
    );
  }

  function closeConfirm() {
    setConfirming(false);
    if (releaseErrors.length) {
      setReleaseErrors([]);
      void check(); // The release failed, so the plan may be out of date.
    }
  }

  return (
    <>
      <SectionCard title="What do you need?">
        <form className="flex flex-column gap-3" onSubmit={check} noValidate>
          <FormErrors errors={errors} />
          <div className="grid align-items-end">
            <div className="col-12 sm:col-6 lg:col-3 flex flex-column gap-2">
              <label htmlFor="alloc-category">Category</label>
              <Dropdown
                inputId="alloc-category"
                value={category}
                options={categoryOptions}
                onChange={(e) => {
                  setCategory(e.value as string);
                  setProduct(null);
                  setPlan(null);
                }}
              />
            </div>
            <div className="col-12 sm:col-6 lg:col-3 flex flex-column gap-2">
              <label htmlFor="alloc-product">Product</label>
              <Dropdown
                inputId="alloc-product"
                value={product}
                options={productOptions}
                placeholder="Choose a product"
                filter
                emptyMessage="No products in this category"
                emptyFilterMessage="No matching products"
                onChange={(e) => {
                  setProduct(e.value as string);
                  setPlan(null);
                }}
              />
            </div>
            <div className="col-12 sm:col-6 lg:col-2 flex flex-column gap-2">
              <label htmlFor="alloc-date">Needed on</label>
              <Calendar
                inputId="alloc-date"
                value={neededOn}
                minDate={startOfToday()}
                dateFormat="dd M yy"
                showIcon
                readOnlyInput
                onChange={(e) => {
                  setNeededOn((e.value as Date | null) ?? startOfToday());
                  setPlan(null);
                }}
              />
            </div>
            <div className="col-12 sm:col-6 lg:col-2 flex flex-column gap-2">
              <label htmlFor="alloc-qty">How much{unit ? ` (${unit})` : ""}</label>
              <InputNumber
                inputId="alloc-qty"
                value={quantity}
                mode="decimal"
                maxFractionDigits={3}
                min={0}
                placeholder="0"
                onValueChange={(e) => {
                  setQuantity(e.value ?? null);
                  setPlan(null);
                }}
              />
            </div>
            <div className="col-12 lg:col-2">
              <Button type="submit" label="Check stock" icon="pi pi-search" className="w-full" loading={busy && !confirming} />
            </div>
          </div>
          <small className="text-color-secondary line-height-3">
            Uses lots that passed the quality check and are still within best-before on the day you need it. Pick a later
            day to plan ahead. The smallest batch is used first, then the next smallest, so big batches stay whole and are
            easy to sell if they aren&apos;t needed.
          </small>
        </form>
      </SectionCard>

      {plan && (
        <PlanView
          plan={plan}
          busy={busy}
          onRelease={() => setConfirming(true)}
          shortage={{ canAdd: !!demandProductId, onAdd: (qty) => setShortageQty(qty) }}
        />
      )}

      {shortageQty !== null && plan && demandProductId && (
        <ShortageDemandDialog
          plan={plan}
          productId={demandProductId}
          defaultQuantity={shortageQty}
          onClose={() => setShortageQty(null)}
          onDone={(result) => {
            setShortageQty(null);
            onNotify(result);
            // Check again, so the plan lists the new demand and what's still uncovered.
            void check();
          }}
        />
      )}

      {confirming && plan && (
        <Dialog
          visible
          modal
          draggable={false}
          style={{ width: "30rem" }}
          breakpoints={{ "640px": "95vw" }}
          header={
            plan.shortfall > 0
              ? `Only ${formatQty(plan.covered)} of ${formatQty(plan.requested)} ${plan.unit ?? ""} can be covered`
              : `Release ${formatQty(plan.covered)} ${plan.unit ?? ""} of ${plan.product}?`
          }
          onHide={() => !busy && closeConfirm()}
          footer={
            <div className="flex justify-content-end gap-2">
              <Button
                type="button"
                label={plan.shortfall > 0 ? "No, wait" : "Cancel"}
                severity="secondary"
                outlined
                onClick={closeConfirm}
                disabled={busy}
              />
              <Button
                type="button"
                label={plan.shortfall > 0 ? `Yes, release ${formatQty(plan.covered)} ${plan.unit ?? ""}` : "Release"}
                icon="pi pi-sign-out"
                severity={plan.shortfall > 0 ? "warning" : undefined}
                loading={busy}
                onClick={release}
              />
            </div>
          }
        >
          <div className="flex flex-column gap-3">
            <FormErrors errors={releaseErrors} />
            {plan.shortfall > 0 && (
              <Message
                severity="warn"
                className="w-full justify-content-start"
                text={
                  `Current stock can cover only ${formatQty(plan.covered)} ${plan.unit ?? ""} of the ${formatQty(plan.requested)} ${plan.unit ?? ""} ` +
                  `${plan.product} needed on ${formatDue(plan.neededOn, true)}. ${formatQty(plan.shortfall)} ${plan.unit ?? ""} is still short` +
                  (plan.shortage.uncovered === 0
                    ? " (covered by demand / supplies on their way)."
                    : plan.shortage.uncovered < plan.shortfall
                      ? ` (${formatQty(plan.shortage.uncovered)} not covered by any demand or supply yet).`
                      : ", with no demand or supply covering it yet.") +
                  ` Would you like to release the ${formatQty(plan.covered)} ${plan.unit ?? ""} you have now?`
                }
              />
            )}
            {plan.neededOn !== toIsoDate(startOfToday()) && (
              <Message
                severity="info"
                className="w-full justify-content-start"
                text={`It's needed on ${formatDue(plan.neededOn, true)}. Releasing takes it out of stock now, so it's set aside for that day.`}
              />
            )}
            <p className="m-0 line-height-3">
              Take it out of {plan.lines.length} lot{plan.lines.length === 1 ? "" : "s"}:{" "}
              {plan.lines.map((l) => `${l.lot.code} (${formatQty(l.take)})`).join(", ")}.
            </p>
            <div className="flex flex-column gap-2">
              <label htmlFor="alloc-reason">What it&apos;s for (optional)</label>
              <InputText id="alloc-reason" value={reason} maxLength={200} placeholder="e.g. Kitchen, Order #12" onChange={(e) => setReason(e.target.value)} />
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}

/**
 * The missing quantity, shown as the plan's last row. Its state lives in the row data: the table's cells are memoized
 * on row data, so a change kept only in a cell renderer's closure wouldn't re-render them.
 */
type ShortageRow = { shortage: number; canAdd: boolean } & AllocationPlan["shortage"];
type PlanRow = AllocationLine | ShortageRow;
const isShortage = (r: PlanRow): r is ShortageRow => "shortage" in r;
const NOT_IN_STOCK = <span className="text-color-secondary">Not in stock</span>;

function PlanView({
  plan,
  busy,
  onRelease,
  shortage,
}: {
  plan: AllocationPlan;
  busy: boolean;
  onRelease: () => void;
  /** `onAdd` opens the shortage dialog at that quantity. */
  shortage: { canAdd: boolean; onAdd: (quantity: number) => void };
}) {
  const u = plan.unit ?? "";
  const rows: PlanRow[] =
    plan.shortfall > 0 ? [...plan.lines, { shortage: plan.shortfall, canAdd: shortage.canAdd, ...plan.shortage }] : plan.lines;
  const { skipped, incoming } = plan;
  const by = formatDue(plan.neededOn, true);
  return (
    <SectionCard
      className="mt-3"
      flush
      title={
        <span className="flex align-items-center gap-2 flex-wrap">
          Release plan · {plan.product} · needed {formatDue(plan.neededOn, true)}
          {plan.shortfall === 0 ? (
            <Tag value={`Covered: ${formatQty(plan.covered)} ${u}`} severity="success" icon="pi pi-check" />
          ) : (
            <Tag value={`Short by ${formatQty(plan.shortfall)} ${u}`} severity={plan.covered > 0 ? "warning" : "danger"} icon="pi pi-exclamation-triangle" />
          )}
        </span>
      }
      actions={
        plan.lines.length > 0 &&
        (plan.shortfall > 0 ? (
          <Button
            type="button"
            label={`Release ${formatQty(plan.covered)} ${u} available`}
            icon="pi pi-exclamation-triangle"
            severity="warning"
            size="small"
            onClick={onRelease}
            disabled={busy}
            title={`Stock covers only ${formatQty(plan.covered)} of ${formatQty(plan.requested)} ${u}; you'll be asked to confirm.`}
          />
        ) : (
          <Button type="button" label="Release from stock" icon="pi pi-sign-out" size="small" onClick={onRelease} disabled={busy} />
        ))
      }
    >
      <div className="px-4 pt-3 flex flex-column gap-2">
        <span className="text-color-secondary">
          Needed {formatQty(plan.requested)} {u} · usable stock {formatQty(plan.available)} {u}
        </span>
        {skipped.expiredLots > 0 && (
          <Message
            severity="warn"
            className="w-full justify-content-start"
            text={`${skipped.expiredLots} lot${skipped.expiredLots === 1 ? " is" : "s are"} past best-before by ${by} (${formatQty(skipped.expiredQuantity)} ${u}) and not used.`}
          />
        )}
        {skipped.awaitingInspectionLots > 0 && (
          <Message
            severity="info"
            className="w-full justify-content-start"
            text={`${skipped.awaitingInspectionLots} lot${skipped.awaitingInspectionLots === 1 ? " is" : "s are"} awaiting a quality check (${formatQty(skipped.awaitingInspectionQuantity)} ${u}) and not used yet.`}
          />
        )}
        {plan.shortfall === 0 && (incoming.agreedSupplies > 0 || incoming.pendingSupplies > 0) && (
          <Message
            severity="info"
            className="w-full justify-content-start"
            text={
              `Expected by ${by}: ` +
              [
                incoming.agreedSupplies > 0 && `${formatQty(incoming.agreedQuantity)} ${u} agreed (${incoming.agreedSupplies} suppl${incoming.agreedSupplies === 1 ? "y" : "ies"})`,
                incoming.pendingSupplies > 0 && `${formatQty(incoming.pendingQuantity)} ${u} pending (${incoming.pendingSupplies} suppl${incoming.pendingSupplies === 1 ? "y" : "ies"})`,
              ]
                .filter(Boolean)
                .join(" and ") +
              ". It isn't in stock yet, so it's not in this plan. Once delivered and checked, it can be allocated."
            }
          />
        )}
      </div>
      <DataTable
        value={rows}
        dataKey={(r: PlanRow) => (isShortage(r) ? "shortage" : r.lot.id)}
        className="app-table mt-2"
        rowClassName={(r: PlanRow) => (isShortage(r) ? "app-shortage-row" : "")}
        emptyMessage="No usable stock of this product."
      >
        <Column header="#" body={(r: PlanRow, o) => (isShortage(r) ? <i className="pi pi-exclamation-triangle text-red-500" /> : o.rowIndex + 1)} style={{ width: "3rem" }} />
        <Column
          header="Code"
          body={(r: PlanRow) =>
            isShortage(r) ? (
              <Tag value="Shortage" severity="danger" icon="pi pi-minus-circle" />
            ) : (
              <span className="font-semibold" style={{ fontFamily: "ui-monospace, Menlo, monospace" }}>{r.lot.code}</span>
            )
          }
        />
        <Column header="Stocked" body={(r: PlanRow) => (isShortage(r) ? NOT_IN_STOCK : formatDue(r.lot.stockedAt, true))} />
        <Column header="Quality" body={(r: PlanRow) => (isShortage(r) ? null : r.lot.quality && <Tag value={QUALITY_LABELS[r.lot.quality]} severity={QUALITY_SEVERITY[r.lot.quality]} />)} />
        <Column
          header="Best before"
          body={(r: PlanRow) =>
            isShortage(r) ? null : (
              <div className="flex flex-column">
                <span>{formatDue(r.lot.bestBefore!, true)}</span>
                <small className="text-color-secondary">{spareLabel(r.lot.daysLeft)}</small>
              </div>
            )
          }
        />
        <Column header="In lot" body={(r: PlanRow) => (isShortage(r) ? `0 ${u}` : `${formatQty(r.lot.remaining)} ${u}`)} />
        <Column
          header="Take"
          body={(r: PlanRow) =>
            isShortage(r) ? (
              <div className="flex flex-column">
                <span className="font-semibold text-red-500 white-space-nowrap">
                  {formatQty(r.shortage)} {u} short
                </span>
                {(r.expected > 0 || r.askedFor > 0) && (
                  <small className="text-color-secondary white-space-nowrap">
                    {[r.expected > 0 && `${formatQty(r.expected)} expected`, r.askedFor > 0 && `${formatQty(r.askedFor)} on demand`, `${formatQty(r.uncovered)} uncovered`]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                )}
              </div>
            ) : (
              <span className="font-semibold">
                {formatQty(r.take)} {u}
              </span>
            )
          }
        />
        <Column
          header="Left after"
          body={(r: PlanRow) => {
            if (!isShortage(r)) return `${formatQty(r.remainingAfter)} ${u}`;
            const hint = r.canAdd ? undefined : "Add this product to your Products list to create a demand for it.";
            if (r.uncovered === 0) {
              return (
                <div className="flex flex-column align-items-start gap-1">
                  <Tag value="Covered by demand / supplies" severity="success" icon="pi pi-check" />
                  <Button type="button" label="Add more" icon="pi pi-plus" size="small" text className="p-0" disabled={!r.canAdd} title={hint} onClick={() => shortage.onAdd(r.shortage)} />
                </div>
              );
            }
            return (
              <span title={hint}>
                <Button
                  type="button"
                  label={r.uncovered < r.shortage ? `Add demand · ${formatQty(r.uncovered)}` : "Add demand"}
                  icon="pi pi-plus-circle"
                  size="small"
                  severity="danger"
                  outlined
                  className="white-space-nowrap"
                  disabled={!r.canAdd}
                  onClick={() => shortage.onAdd(r.uncovered)}
                />
              </span>
            );
          }}
        />
      </DataTable>
      {plan.shortfall > 0 && !shortage.canAdd && (
        <p className="px-4 m-0 pb-3 text-color-secondary">
          To add a demand for the shortage, add {plan.product} to your Products list first.
        </p>
      )}
      {plan.shortfall > 0 && (plan.demands.length > 0 || incoming.supplies.length > 0) && <HandlingShortage plan={plan} />}
    </SectionCard>
  );
}

const demandTag = (d: AllocationDemand) =>
  !d.post ? (
    <Tag value="Not on market" severity="secondary" />
  ) : d.post.status === "OPEN" ? (
    <Tag value={`On market · ${audienceLabel(d.post.visibleTo)}`} severity="info" icon="pi pi-megaphone" />
  ) : (
    <Tag value="Market post closed" severity="secondary" icon="pi pi-lock" />
  );

/** Demands and supplies already working on the shortage, so the buyer can manage it instead of asking again. */
function HandlingShortage({ plan }: { plan: AllocationPlan }) {
  const u = plan.unit ?? "";
  const { demands, incoming, shortage } = plan;
  const periodText = (d: AllocationDemand) =>
    d.period === "DAILY" ? formatDue(d.periodStart, true) : `${formatDue(d.periodStart)} – ${formatDue(d.periodEnd, true)}`;
  return (
    <div className="app-shortage-handling mx-4 mb-4 mt-1 p-3 border-round flex flex-column gap-3">
      <div className="flex align-items-center justify-content-between gap-2 flex-wrap">
        <span className="font-semibold">
          <i className="pi pi-sitemap mr-2" />
          Handling this shortage
        </span>
        <span className="text-color-secondary">
          {formatQty(plan.shortfall)} {u} short · {formatQty(shortage.expected)} expected · {formatQty(shortage.askedFor)} on demand ·{" "}
          <span className={shortage.uncovered > 0 ? "text-red-500 font-semibold" : "text-green-600 font-semibold"}>
            {formatQty(shortage.uncovered)} uncovered
          </span>
        </span>
      </div>

      {demands.length > 0 && (
        <div className="flex flex-column gap-2">
          <small className="text-color-secondary font-medium">Open demands due by {formatDue(plan.neededOn, true)}</small>
          {demands.map((d) => (
            <div key={d.id} className="flex align-items-center gap-2 flex-wrap">
              <i className="pi pi-file-edit text-color-secondary" />
              <span className="font-medium">
                {PERIOD_LABELS[d.period]} · {periodText(d)}
              </span>
              <span>
                · {formatQty(d.quantity)} {u}, <strong>{formatQty(d.open)} still open</strong>
              </span>
              {demandTag(d)}
              {(d.supplied > 0 || d.agreed > 0 || d.pending > 0) && (
                <small className="text-color-secondary">
                  {[d.supplied > 0 && `${formatQty(d.supplied)} supplied`, d.agreed > 0 && `${formatQty(d.agreed)} agreed`, d.pending > 0 && `${formatQty(d.pending)} pending`]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              )}
            </div>
          ))}
        </div>
      )}

      {incoming.supplies.length > 0 && (
        <div className="flex flex-column gap-2">
          <small className="text-color-secondary font-medium">Supplies expected by {formatDue(plan.neededOn, true)} (counted once delivered and checked)</small>
          {incoming.supplies.map((s) => (
            <div key={s.id} className="flex align-items-center gap-2 flex-wrap">
              <i className="pi pi-truck text-color-secondary" />
              <span className="font-medium">{s.supplierName}</span>
              <span>
                · {formatQty(s.quantity)} {u} · {formatDue(s.date, true)}
              </span>
              <Tag value={SUPPLY_STATUS_LABELS[s.status]} severity={SUPPLY_STATUS_SEVERITY[s.status]} />
              {demands.some((d) => d.id === s.demandId) && <small className="text-color-secondary">for an open demand above</small>}
            </div>
          ))}
        </div>
      )}

      <div>
        <Link href="/dashboard/supply-demand">
          <Button type="button" label="Manage in Supply & demand" icon="pi pi-arrow-right" iconPos="right" size="small" text className="p-0" />
        </Link>
      </div>
    </div>
  );
}

/** Midnight today in the viewer's time zone (the earliest day that can be chosen). */
function startOfToday(): Date {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
