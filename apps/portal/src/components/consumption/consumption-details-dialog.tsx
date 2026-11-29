"use client";

import Link from "next/link";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dialog } from "primereact/dialog";
import { Tag } from "primereact/tag";
import type { ReactNode } from "react";
import { type ConsumptionRow, formatLkr, PERIOD_LABELS, type Supply } from "@/lib/types";
import { formatDue, formatQty, SUPPLY_STATUS_LABELS, SUPPLY_STATUS_SEVERITY } from "../supply-demand/demand-utils";
import { formatPeriod } from "./period-dates";
import type { PeriodGroup, ProductLine } from "./reconcile";

const round2 = (n: number) => Math.round(n * 100) / 100;
const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Supplies for the line's product (by id, or by name when the product was deleted) dated inside the period. */
function suppliesFor(line: ProductLine, group: PeriodGroup, supplies: Supply[]) {
  const sameProduct = (s: Supply) =>
    line.productId ? s.productId === line.productId : s.product.toLowerCase() === line.product.toLowerCase();
  const inPeriod = (s: Supply) => s.date >= group.periodStart && s.date <= group.periodEnd;
  const mine = supplies.filter((s) => sameProduct(s) && inPeriod(s));
  return {
    delivered: mine.filter((s) => s.status === "SUPPLIED" && s.consumptionRecordId).sort((a, b) => a.date.localeCompare(b.date)),
    expected: mine.filter((s) => s.status === "PENDING" || s.status === "AGREED").sort((a, b) => a.date.localeCompare(b.date)),
  };
}

/** "Weekly · 23–29 Nov 2026 · portion due Wed, 25 Nov" */
function demandLabel(s: Supply) {
  const period = formatPeriod({ period: s.demandPeriod, periodStart: s.demandPeriodStart, periodEnd: s.demandPeriodEnd });
  return `${PERIOD_LABELS[s.demandPeriod]} · ${period}${s.portionDueDate ? ` · portion due ${formatDue(s.portionDueDate)}` : ""}`;
}

/** Details of one product in one period: its records (each with edit/delete) and the supplier deliveries behind them. */
export function ConsumptionDetailsDialog({
  group,
  line,
  supplies,
  sourceTag,
  onClose,
  onEdit,
  onDelete,
}: {
  group: PeriodGroup;
  line: ProductLine;
  supplies: Supply[];
  /** The line's Entered/Calculated tag, as shown in the table (weekly/monthly only). */
  sourceTag?: ReactNode;
  onClose: () => void;
  onEdit: (row: ConsumptionRow) => void;
  onDelete: (row: ConsumptionRow) => void;
}) {
  const { effective } = line;
  const { delivered, expected } = suppliesFor(line, group, supplies);
  const fromSupplies = {
    quantity: round3(delivered.reduce((n, s) => n + s.quantity, 0)),
    amount: round2(delivered.reduce((n, s) => n + (s.unitPrice ?? 0) * s.quantity, 0)),
  };
  const sameUnit = delivered.every((s) => s.unit === effective.unit);
  const byHand = sameUnit ? round3(effective.quantity - fromSupplies.quantity) : 0;
  const unitPrice = effective.quantity > 0 ? round2(effective.amountSpent / effective.quantity) : null;
  /** The supply that created a record, if any. */
  const supplyOf = new Map(supplies.filter((s) => s.consumptionRecordId).map((s) => [s.consumptionRecordId!, s]));

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "48rem" }}
      breakpoints={{ "960px": "95vw" }}
      header={`${line.product} · ${formatPeriod(group)}`}
      onHide={onClose}
      footer={
        <div className="flex justify-content-between align-items-center gap-2 flex-wrap">
          <Link href="/dashboard/supply-demand">Open Supply &amp; demand</Link>
          <Button type="button" label="Close" severity="secondary" outlined onClick={onClose} autoFocus />
        </div>
      }
    >
      <div className="flex flex-column gap-4">
        <dl className="app-delete-summary m-0">
          <div className="flex justify-content-between gap-3">
            <dt className="text-color-secondary">Period</dt>
            <dd className="m-0 font-medium text-right">
              {PERIOD_LABELS[group.period]} · {formatPeriod(group)}
            </dd>
          </div>
          <div className="flex justify-content-between gap-3">
            <dt className="text-color-secondary">Category</dt>
            <dd className="m-0 font-medium text-right">{line.category ?? "Uncategorized"}</dd>
          </div>
          <div className="flex justify-content-between gap-3">
            <dt className="text-color-secondary">Quantity</dt>
            <dd className="m-0 font-medium text-right">
              {formatQty(effective.quantity)} {effective.unit}
            </dd>
          </div>
          <div className="flex justify-content-between gap-3">
            <dt className="text-color-secondary">Unit price</dt>
            <dd className="m-0 font-medium text-right">{unitPrice === null ? "—" : `${formatLkr(unitPrice)} / ${effective.unit}`}</dd>
          </div>
          <div className="flex justify-content-between gap-3">
            <dt className="text-color-secondary">Spent</dt>
            <dd className="m-0 font-medium text-right">{formatLkr(effective.amountSpent)}</dd>
          </div>
          {sourceTag && (
            <div className="flex justify-content-between align-items-center gap-3">
              <dt className="text-color-secondary">Source</dt>
              <dd className="m-0 text-right">{sourceTag}</dd>
            </div>
          )}
        </dl>

        {line.entered.length > 0 && (
          <section className="flex flex-column gap-2">
            <h3 className="m-0 text-base font-semibold">
              {line.entered.length === 1 ? "Record" : `Records (${line.entered.length})`}
            </h3>
            <DataTable value={line.entered} dataKey="id" size="small" className="app-table">
              <Column
                header="Quantity"
                body={(r: ConsumptionRow) => (
                  <strong className="white-space-nowrap">
                    {formatQty(r.quantity)} {r.unit}
                  </strong>
                )}
              />
              <Column
                header="Unit price"
                body={(r: ConsumptionRow) =>
                  r.quantity > 0 ? (
                    <span className="white-space-nowrap">
                      {formatLkr(round2(r.amountSpent / r.quantity))} <span className="text-color-secondary">/ {r.unit}</span>
                    </span>
                  ) : (
                    "—"
                  )
                }
              />
              <Column header="Spent" body={(r: ConsumptionRow) => formatLkr(r.amountSpent)} />
              <Column
                header="From"
                body={(r: ConsumptionRow) => {
                  const s = r.id ? supplyOf.get(r.id) : undefined;
                  return s ? (
                    <span className="flex flex-column gap-1">
                      <Tag value={`Supply · ${s.supplierName}`} severity="success" />
                      <small className="text-color-secondary">Supplied {formatDue(s.date, true)}</small>
                    </span>
                  ) : (
                    <span className="text-color-secondary">Entered by hand</span>
                  );
                }}
              />
              <Column
                header={<span className="p-hidden-accessible">Actions</span>}
                align="right"
                body={(r: ConsumptionRow) => (
                  <div className="flex justify-content-end gap-1">
                    <Button
                      type="button"
                      icon="pi pi-pencil"
                      rounded
                      text
                      aria-label={`Edit this ${formatQty(r.quantity)} ${r.unit} record`}
                      tooltip="Edit"
                      tooltipOptions={{ position: "top" }}
                      onClick={() => onEdit(r)}
                    />
                    <Button
                      type="button"
                      icon="pi pi-trash"
                      rounded
                      text
                      severity="danger"
                      aria-label={`Delete this ${formatQty(r.quantity)} ${r.unit} record`}
                      tooltip="Delete"
                      tooltipOptions={{ position: "top" }}
                      onClick={() => onDelete(r)}
                    />
                  </div>
                )}
              />
            </DataTable>
            {line.entered.some((r) => r.id && supplyOf.has(r.id)) && (
              <small className="text-color-secondary line-height-3">
                Records from a supply follow that supply. To change the quantity or price, edit the supply on the Supply &amp;
                demand page; editing the record here changes only your consumption.
              </small>
            )}
          </section>
        )}

        <section className="flex flex-column gap-2">
          <h3 className="m-0 text-base font-semibold">Supply breakdown</h3>
          {delivered.length ? (
            <>
              <small className="text-color-secondary line-height-3">
                From supplies:{" "}
                <strong>
                  {formatQty(fromSupplies.quantity)} {effective.unit} ({formatLkr(fromSupplies.amount)})
                </strong>
                {byHand > 0 && (
                  <>
                    {" "}
                    · Entered by hand:{" "}
                    <strong>
                      {formatQty(byHand)} {effective.unit}
                    </strong>
                  </>
                )}
                {byHand < 0 && " · Your own figure for this period is less than what was supplied."}
              </small>
              <DataTable value={delivered} dataKey="id" size="small" className="app-table">
                <Column header="Supplier" field="supplierName" className="font-medium" />
                <Column header="Supplied on" body={(s: Supply) => <span className="white-space-nowrap">{formatDue(s.date, true)}</span>} />
                <Column
                  header="Quantity"
                  body={(s: Supply) => (
                    <span className="white-space-nowrap">
                      {formatQty(s.quantity)} {s.unit}
                    </span>
                  )}
                />
                <Column
                  header="Unit price"
                  body={(s: Supply) =>
                    s.unitPrice === null ? (
                      "—"
                    ) : (
                      <span className="white-space-nowrap">
                        {formatLkr(s.unitPrice)} <span className="text-color-secondary">/ {s.unit}</span>
                      </span>
                    )
                  }
                />
                <Column
                  header="Amount"
                  body={(s: Supply) => (s.unitPrice === null ? "—" : formatLkr(round2(s.unitPrice * s.quantity)))}
                />
                <Column header="For demand" body={(s: Supply) => <small className="line-height-3">{demandLabel(s)}</small>} />
              </DataTable>
            </>
          ) : (
            <small className="text-color-secondary line-height-3">
              Not from a supply. This was entered by hand{line.entered.length === 0 ? " (or calculated from records entered by hand)" : ""}.
            </small>
          )}
        </section>

        {expected.length > 0 && (
          <section className="flex flex-column gap-2">
            <h3 className="m-0 text-base font-semibold">Still expected in this period</h3>
            <ul className="m-0 p-0 list-none flex flex-column gap-2">
              {expected.map((s) => (
                <li key={s.id} className="flex align-items-center gap-2 flex-wrap">
                  <Tag value={SUPPLY_STATUS_LABELS[s.status]} severity={SUPPLY_STATUS_SEVERITY[s.status]} />
                  <span className="font-medium">{s.supplierName}</span>
                  <span className="text-color-secondary">
                    {formatQty(s.quantity)} {s.unit} · expected {formatDue(s.date, true)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Dialog>
  );
}
