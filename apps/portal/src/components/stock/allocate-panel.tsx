"use client";

import { Button } from "primereact/button";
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
import type { AllocationLine, AllocationPlan, Product, ProductCategory, StockLot } from "@/lib/types";
import { FormErrors } from "../form-errors";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { daysLeftLabel, QUALITY_LABELS, QUALITY_SEVERITY } from "./stock-utils";

const ALL = "__all";
const UNCATEGORIZED = "__none";
/** Product option values: a product id, or `name:<product>` for stock on demands without a product. */
const NAME_PREFIX = "name:";

/**
 * Choose a product and how much is needed; the plan covers it from lots that are checked and still within
 * best-before today, smallest batch first, so big batches stay whole and are easy to sell if not needed.
 */
export function AllocatePanel({
  products,
  categories,
  lots,
  onReleased,
}: {
  products: Product[];
  categories: ProductCategory[];
  /** In-stock lots, to show how much of each product there is. */
  lots: StockLot[];
  /** After a release: what happened, and the saved release to show. */
  onReleased: (detail: string, allocationId: string | null) => void;
}) {
  const [category, setCategory] = useState<string>(ALL);
  const [product, setProduct] = useState<string | null>(null);
  const [quantity, setQuantity] = useState<number | null>(null);
  const [plan, setPlan] = useState<AllocationPlan | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState("");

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
    return product!.startsWith(NAME_PREFIX) ? { product: product!.slice(NAME_PREFIX.length), quantity } : { productId: product, quantity };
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
    setBusy(true);
    const result = await apiRequest<AllocationPlan>("POST", "/api/stock/allocate", { ...body(), reason: reason.trim() || undefined });
    setBusy(false);
    setConfirming(false);
    if (!result.ok) return setErrors(result.errors);
    const p = result.data;
    setPlan(null);
    setQuantity(null);
    setReason("");
    onReleased(
      `${p.code ? `${p.code}: released` : "Released"} ${formatQty(p.covered)} ${p.unit ?? ""} of ${p.product} from ${p.lines.length} lot${p.lines.length === 1 ? "" : "s"}` +
        (p.shortfall > 0 ? `; ${formatQty(p.shortfall)} ${p.unit ?? ""} still short.` : "."),
      p.allocationId,
    );
  }

  return (
    <>
      <SectionCard title="What do you need?">
        <form className="flex flex-column gap-3" onSubmit={check} noValidate>
          <FormErrors errors={errors} />
          <div className="grid align-items-end">
            <div className="col-12 md:col-3 flex flex-column gap-2">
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
            <div className="col-12 md:col-4 flex flex-column gap-2">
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
            <div className="col-12 md:col-3 flex flex-column gap-2">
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
            <div className="col-12 md:col-2">
              <Button type="submit" label="Check stock" icon="pi pi-search" className="w-full" loading={busy && !confirming} />
            </div>
          </div>
          <small className="text-color-secondary line-height-3">
            Uses lots that passed the quality check and are within best-before today. The smallest batch is used first, then
            the next smallest, so big batches stay whole and are easy to sell if they aren&apos;t needed.
          </small>
        </form>
      </SectionCard>

      {plan && <PlanView plan={plan} busy={busy} onRelease={() => setConfirming(true)} />}

      {confirming && plan && (
        <Dialog
          visible
          modal
          draggable={false}
          style={{ width: "30rem" }}
          breakpoints={{ "640px": "95vw" }}
          header={`Release ${formatQty(plan.covered)} ${plan.unit ?? ""} of ${plan.product}?`}
          onHide={() => !busy && setConfirming(false)}
          footer={
            <div className="flex justify-content-end gap-2">
              <Button type="button" label="Cancel" severity="secondary" outlined onClick={() => setConfirming(false)} disabled={busy} />
              <Button type="button" label="Release" icon="pi pi-sign-out" loading={busy} onClick={release} />
            </div>
          }
        >
          <div className="flex flex-column gap-3">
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

function PlanView({ plan, busy, onRelease }: { plan: AllocationPlan; busy: boolean; onRelease: () => void }) {
  const u = plan.unit ?? "";
  const { skipped } = plan;
  return (
    <SectionCard
      className="mt-3"
      flush
      title={
        <span className="flex align-items-center gap-2 flex-wrap">
          Release plan · {plan.product}
          {plan.shortfall === 0 ? (
            <Tag value={`Covered: ${formatQty(plan.covered)} ${u}`} severity="success" icon="pi pi-check" />
          ) : (
            <Tag value={`Short by ${formatQty(plan.shortfall)} ${u}`} severity={plan.covered > 0 ? "warning" : "danger"} icon="pi pi-exclamation-triangle" />
          )}
        </span>
      }
      actions={plan.lines.length > 0 && <Button type="button" label="Release from stock" icon="pi pi-sign-out" size="small" onClick={onRelease} disabled={busy} />}
    >
      <div className="px-4 pt-3 flex flex-column gap-2">
        <span className="text-color-secondary">
          Needed {formatQty(plan.requested)} {u} · usable stock {formatQty(plan.available)} {u}
        </span>
        {skipped.expiredLots > 0 && (
          <Message
            severity="warn"
            className="w-full justify-content-start"
            text={`${skipped.expiredLots} lot${skipped.expiredLots === 1 ? " is" : "s are"} past best-before (${formatQty(skipped.expiredQuantity)} ${u}) and not used. Discard ${skipped.expiredLots === 1 ? "it" : "them"} from In stock.`}
          />
        )}
        {skipped.awaitingInspectionLots > 0 && (
          <Message
            severity="info"
            className="w-full justify-content-start"
            text={`${skipped.awaitingInspectionLots} lot${skipped.awaitingInspectionLots === 1 ? " is" : "s are"} awaiting a quality check (${formatQty(skipped.awaitingInspectionQuantity)} ${u}) and not used yet.`}
          />
        )}
      </div>
      <DataTable value={plan.lines} dataKey="lot.id" className="app-table mt-2" emptyMessage="No usable stock of this product.">
        <Column header="#" body={(_: AllocationLine, o) => o.rowIndex + 1} style={{ width: "3rem" }} />
        <Column header="Code" body={(l: AllocationLine) => <span className="font-semibold" style={{ fontFamily: "ui-monospace, Menlo, monospace" }}>{l.lot.code}</span>} />
        <Column header="Stocked" body={(l: AllocationLine) => formatDue(l.lot.stockedAt, true)} />
        <Column header="Quality" body={(l: AllocationLine) => l.lot.quality && <Tag value={QUALITY_LABELS[l.lot.quality]} severity={QUALITY_SEVERITY[l.lot.quality]} />} />
        <Column
          header="Best before"
          body={(l: AllocationLine) => (
            <div className="flex flex-column">
              <span>{formatDue(l.lot.bestBefore!, true)}</span>
              <small className="text-color-secondary">{daysLeftLabel(l.lot.daysLeft)}</small>
            </div>
          )}
        />
        <Column header="In lot" body={(l: AllocationLine) => `${formatQty(l.lot.remaining)} ${u}`} />
        <Column header="Take" body={(l: AllocationLine) => <span className="font-semibold">{formatQty(l.take)} {u}</span>} />
        <Column header="Left after" body={(l: AllocationLine) => `${formatQty(l.remainingAfter)} ${u}`} />
      </DataTable>
    </SectionCard>
  );
}
