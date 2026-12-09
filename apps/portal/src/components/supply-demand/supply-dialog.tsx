"use client";

import { AutoComplete } from "primereact/autocomplete";
import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { InputTextarea } from "primereact/inputtextarea";
import { type FormEvent, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { apiRequest } from "@/lib/api";
import type { Demand, Supply, Trader } from "@/lib/types";
import { formatPeriod, fromIsoDate, toIsoDate } from "../consumption/period-dates";
import { FormErrors } from "../form-errors";
import { formatDue, formatQty, remainingOf } from "./demand-utils";


/** Record a supply against `demand` (no `supply`) or edit one. Quantity is in the demand's unit. */
export function SupplyDialog({
  demand,
  supply,
  supplierNames,
  traders,
  onClose,
  onSaved,
}: {
  demand: Demand;
  supply?: Supply;
  /** Supplier names used before, suggested after the user's own traders. */
  supplierNames: string[];
  /** The user's traders, suggested first. Choosing one links the supply to that trader. */
  traders: Trader[];
  onClose: () => void;
  onSaved: (s: Supply) => void;
}) {
  const usesPortions = demand.fulfillment === "PORTIONS";
  /** New supplies default to the first portion that still needs something. */
  const firstOpen = demand.portions.find((p) => remainingOf(p.quantity, p.committed) > 0);
  const delivered = supply?.status === "SUPPLIED";
  /** This supply's own quantity, when editing it, is already in the committed totals. */
  const own = (pid: string | null) => (supply && supply.status !== "CANCELLED" && supply.portionId === pid ? supply.quantity : 0);
  const [portionId, setPortionId] = useState<string | null>(supply ? supply.portionId : (firstOpen?.id ?? null));
  const [supplierName, setSupplierName] = useState(supply?.supplierName ?? "");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  /** Your traders' Traders page, in whichever portal this is. */
  const tradersHref = `/${usePathname().split("/")[1] || "dashboard"}/traders`;
  /** Names of your traders map to that trader; other names are free text. */
  const traderByName = new Map(traders.map((x) => [x.name.trim().toLowerCase(), x]));
  const listed = traderByName.get(supplierName.trim().toLowerCase()) ?? null;
  const allNames = [...traders.map((x) => x.name), ...supplierNames.filter((n) => !traderByName.has(n.trim().toLowerCase()))];
  // New supplies are expected on the chosen portion's due day; the user can still pick another day.
  const [date, setDate] = useState<Date | null>(() =>
    supply ? fromIsoDate(supply.date) : usesPortions && firstOpen ? fromIsoDate(firstOpen.dueDate) : new Date(),
  );
  const [quantity, setQuantity] = useState<number | null>(() => {
    if (supply) return supply.quantity;
    const left = firstOpen && usesPortions ? remainingOf(firstOpen.quantity, firstOpen.committed) : remainingOf(demand.quantity, demand.committed);
    return left > 0 ? left : null;
  });
  const [unitPrice, setUnitPrice] = useState<number | null>(supply?.unitPrice ?? null);
  const [notes, setNotes] = useState(supply?.notes ?? "");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "supply-form";

  const portionOptions = demand.portions.map((p) => {
    const left = remainingOf(p.quantity, p.committed - own(p.id));
    return {
      label: `Due ${formatDue(p.dueDate)} · ${formatQty(p.quantity)} ${demand.unit} · ${left > 0 ? `${formatQty(left)} not arranged yet` : "fully arranged"}`,
      value: p.id,
    };
  });
  const portion = demand.portions.find((p) => p.id === portionId);
  /** What the chosen portion still needs, not counting this supply when editing it. */
  const portionLeft = portion
    ? remainingOf(portion.quantity, portion.committed - own(portion.id))
    : 0;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!supplierName.trim()) problems.push("Enter the supplier's name.");
    if (usesPortions && !portionId) problems.push("Choose which portion this supply is for.");
    if (!date) problems.push("Choose the day it was supplied.");
    if (!quantity || quantity <= 0) problems.push("Enter the quantity supplied.");
    if (problems.length) return setErrors(problems);

    const body = {
      portionId: usesPortions ? portionId : null,
      supplierName: supplierName.trim(),
      traderId: listed?.id ?? null,
      date: toIsoDate(date!),
      quantity,
      unitPrice,
      notes: notes.trim(),
    };
    setBusy(true);
    setErrors([]);
    const result = supply
      ? await apiRequest<Supply>("PATCH", `/api/supplies/${supply.id}`, body)
      : await apiRequest<Supply>("POST", "/api/supplies", { demandId: demand.id, ...body });
    setBusy(false);
    if (result.ok) onSaved(result.data);
    else setErrors(result.errors);
  }

  const left = remainingOf(demand.quantity, demand.committed - (supply && supply.status !== "CANCELLED" ? supply.quantity : 0));

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "36rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={supply ? `Edit supply · ${demand.product}` : `Add supply · ${demand.product}`}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button
            type="submit"
            form={formId}
            label={busy ? "Saving…" : supply ? "Save changes" : "Add supply"}
            icon="pi pi-check"
            loading={busy}
          />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <small className="text-color-secondary line-height-3">
          Demand for {formatPeriod(demand)}: {formatQty(demand.quantity)} {demand.unit}, {formatQty(demand.supplied)} supplied
          {left > 0 ? `, ${formatQty(left)} not arranged with a supplier yet.` : ", fully arranged."}
          {!supply && " New supplies start as Pending; change the status from the list once it's agreed or delivered."}
        </small>
        <div className="flex flex-column gap-2">
          <span className="flex justify-content-between align-items-center gap-2">
            <label htmlFor="supply-supplier">Supplier</label>
            <Link href={tradersHref} className="text-sm no-underline">
              Manage traders
            </Link>
          </span>
          <AutoComplete
            inputId="supply-supplier"
            value={supplierName}
            suggestions={suggestions}
            completeMethod={(e) => {
              const q = e.query.trim().toLowerCase();
              setSuggestions(allNames.filter((n) => n.toLowerCase().includes(q)));
            }}
            itemTemplate={(n: string) => {
              const x = traderByName.get(n.trim().toLowerCase());
              return (
                <span className="flex flex-column">
                  <span className="flex align-items-center gap-2">
                    {n}
                    {x?.userId && <i className="pi pi-verified text-primary text-sm" title="On AgriSync" />}
                  </span>
                  {x && (x.phone || x.location) && (
                    <small className="text-color-secondary">{[x.phone, x.location].filter(Boolean).join(" · ")}</small>
                  )}
                  {!x && <small className="text-color-secondary">Used before · not in your traders</small>}
                </span>
              );
            }}
            onChange={(e) => setSupplierName(typeof e.value === "string" ? e.value : "")}
            dropdown={allNames.length > 0}
            maxLength={100}
            placeholder="Supplier's name"
            inputClassName="w-full"
            className="w-full"
          />
          {supplierName.trim() && (
            <small className="text-color-secondary">
              {listed ? (
                <>
                  <i className="pi pi-check-circle text-green-500 mr-1" />
                  From your traders{listed.phone ? ` · ${listed.phone}` : ""}
                </>
              ) : (
                <>Not in your traders. You can add them on the Traders page.</>
              )}
            </small>
          )}
        </div>
        {usesPortions && (
          <div className="flex flex-column gap-2">
            <label htmlFor="supply-portion">Which portion is this for?</label>
            <Dropdown
              inputId="supply-portion"
              value={portionId}
              options={portionOptions}
              placeholder="Choose a portion"
              onChange={(e) => {
                setPortionId(e.value as string);
                const p = demand.portions.find((x) => x.id === e.value);
                if (!supply && p) {
                  setQuantity(remainingOf(p.quantity, p.committed) || null);
                  setDate(fromIsoDate(p.dueDate));
                }
              }}
            />
            {portion && (
              <small className="text-color-secondary line-height-3">
                {portionLeft > 0
                  ? `${formatQty(portionLeft)} ${demand.unit} of this portion isn't arranged yet. If this supplier brings less, add the rest from another supplier against the same portion.`
                  : "This portion is already fully arranged with suppliers."}
              </small>
            )}
          </div>
        )}
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="supply-date">{delivered ? "Supplied on" : "Expected on"}</label>
            <Calendar
              inputId="supply-date"
              value={date}
              onChange={(e) => setDate((e.value as Date | null) ?? null)}
              dateFormat="dd M yy"
              maxDate={delivered ? new Date() : undefined}
              showIcon
              readOnlyInput
            />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="supply-quantity">Quantity ({demand.unit})</label>
            <InputNumber
              inputId="supply-quantity"
              value={quantity}
              mode="decimal"
              maxFractionDigits={3}
              min={0}
              placeholder="0"
              onValueChange={(e) => setQuantity(e.value ?? null)}
            />
          </div>
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="supply-unit-price">
            Unit price (Rs. per {demand.unit}{delivered ? "" : ", needed when it's marked supplied"})
          </label>
          <InputNumber
            inputId="supply-unit-price"
            value={unitPrice}
            mode="decimal"
            minFractionDigits={2}
            maxFractionDigits={2}
            min={0}
            placeholder="0.00"
            onValueChange={(e) => setUnitPrice(e.value ?? null)}
          />
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="supply-notes">Notes (optional)</label>
          <InputTextarea id="supply-notes" value={notes} rows={2} maxLength={500} autoResize onChange={(e) => setNotes(e.target.value)} />
        </div>
      </form>
    </Dialog>
  );
}
