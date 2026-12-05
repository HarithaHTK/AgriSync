"use client";

import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { SelectButton } from "primereact/selectbutton";
import { InputNumber } from "primereact/inputnumber";
import { InputTextarea } from "primereact/inputtextarea";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { apiRequest } from "@/lib/api";
import { type Demand, formatLkr, type OfferRequest, PERIOD_LABELS, type ProduceOffer, type SellerOrder } from "@/lib/types";
import { formatPeriod, fromIsoDate, toIsoDate } from "../consumption/period-dates";
import { FormErrors } from "../form-errors";
import { formatDue } from "../supply-demand/demand-utils";
import { POSTER_LABEL, qtyOf } from "./offer-utils";

/** Still not arranged with suppliers: quantity − committed (pending supplies count), never below 0. */
const openOf = (x: { quantity: number; committed: number }) => Math.max(0, Math.round((x.quantity - x.committed) * 1000) / 1000);

/** A target the offer can fill: a buyer's demand (or one portion of it), or a seller's order. */
interface Target {
  key: string;
  label: string;
  needed: number;
  /** Day it's needed by, used as the default delivery day when it's after the offer's first day. */
  due: string;
  body: { demandId: string; portionId?: string } | { orderId: string };
}

function demandTargets(demands: Demand[], unit: string): Target[] {
  const out: Target[] = [];
  for (const d of demands) {
    if (d.unit !== unit) continue;
    const head = `${d.product} · ${PERIOD_LABELS[d.period]} ${formatPeriod(d)}`;
    if (d.fulfillment === "PORTIONS") {
      for (const p of d.portions) {
        const needed = openOf(p);
        if (needed > 0)
          out.push({ key: `${d.id}:${p.id}`, label: `${head} · portion due ${formatDue(p.dueDate)}`, needed, due: p.dueDate, body: { demandId: d.id, portionId: p.id } });
      }
    } else {
      const needed = openOf(d);
      if (needed > 0) out.push({ key: d.id, label: head, needed, due: d.periodStart, body: { demandId: d.id } });
    }
  }
  return out;
}

function orderTargets(orders: SellerOrder[], unit: string): Target[] {
  return orders
    .filter((o) => o.unit === unit && (o.status === "IN_PROGRESS" || o.status === "READY") && o.unassigned > 0 && o.buyerSupplyStatus !== "CANCELLED" && o.buyerSupplyStatus !== null)
    .map((o) => ({
      key: o.id,
      label: `${o.product} for ${o.buyerName} · deliver ${formatDue(o.date)}`,
      needed: o.unassigned,
      due: o.date,
      body: { orderId: o.id },
    }));
}

type Purpose = "ORDER" | "DEMAND" | "STOCK";
const PURPOSE_OPTIONS: { label: string; value: Purpose; icon: string }[] = [
  { label: "For an order", value: "ORDER", icon: "pi pi-box" },
  { label: "For a stock demand", value: "DEMAND", icon: "pi pi-arrow-right-arrow-left" },
  { label: "For my stock", value: "STOCK", icon: "pi pi-warehouse" },
];

/**
 * A buyer requests part of an offer for one of their demands; a seller for one of their orders or for their own
 * stock. The poster reviews it; accepting adds it to the buyer's supplies (or the seller's order) at the offer's
 * price, or (stock) it's the seller's to list under My stocks.
 */
export function OfferRequestDialog({
  offer,
  viewer,
  demands = [],
  orders = [],
  onClose,
  onSent,
}: {
  offer: ProduceOffer;
  viewer: "BUYER" | "SELLER";
  demands?: Demand[];
  orders?: SellerOrder[];
  onClose: () => void;
  onSent: (r: OfferRequest) => void;
}) {
  const qty = qtyOf(offer.unit);
  const isSeller = viewer === "SELLER";
  const orderOptions = useMemo(() => orderTargets(orders, offer.unit), [orders, offer.unit]);
  const demandOptions = useMemo(() => demandTargets(demands, offer.unit), [demands, offer.unit]);
  // Sellers with no matching order start on a stock demand, else own stock, so the dialog is never a dead end.
  const [purpose, setPurpose] = useState<Purpose>(
    !isSeller ? "DEMAND" : orderOptions.length ? "ORDER" : demandOptions.length ? "DEMAND" : "STOCK",
  );
  const targets = !isSeller || purpose === "DEMAND" ? demandOptions : purpose === "ORDER" ? orderOptions : [];
  const forStock = isSeller && purpose === "STOCK";
  const defaultDate = (t: Target | undefined) => fromIsoDate(t && t.due > offer.availableFrom ? t.due : offer.availableFrom);

  const [key, setKey] = useState<string | null>(targets[0]?.key ?? null);
  useEffect(() => {
    // Switching purpose picks the first target of the new kind.
    if (!targets.some((t) => t.key === key)) setKey(targets[0]?.key ?? null);
  }, [targets, key]);
  const target = targets.find((t) => t.key === key);
  const max = forStock ? offer.available : Math.min(offer.available, target?.needed ?? offer.available);
  const [quantity, setQuantity] = useState<number | null>(target || forStock ? max : null);
  const [date, setDate] = useState<Date | null>(() => defaultDate(target));
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "offer-request-form";
  const what = !isSeller || purpose === "DEMAND" ? (isSeller ? "stock demand" : "demand") : "order";
  const outside =
    date !== null && (toIsoDate(date) < offer.availableFrom || (offer.availableUntil !== null && toIsoDate(date) > offer.availableUntil));

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!target && !forStock) problems.push(`Choose which of your ${what}s this is for.`);
    if (!quantity || quantity <= 0) problems.push("Enter how much you want.");
    else if (quantity > max) problems.push(`You can request up to ${qty(max)}.`);
    if (!date) problems.push("Choose the day you want it.");
    if (problems.length) return setErrors(problems);

    setBusy(true);
    setErrors([]);
    const result = await apiRequest<OfferRequest>("POST", "/api/offer-requests", {
      offerId: offer.id,
      ...(forStock ? {} : target!.body),
      quantity,
      date: toIsoDate(date!),
      notes: notes.trim(),
    });
    setBusy(false);
    if (result.ok) onSent(result.data);
    else setErrors(result.errors);
  }

  const total = quantity ? Math.round(quantity * offer.unitPrice * 100) / 100 : null;

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "36rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={
        <span className="flex flex-column gap-1">
          <span>Request · {offer.product}</span>
          <small className="text-color-secondary font-normal">
            {formatLkr(offer.unitPrice)} / {offer.unit} · from {offer.postedBy.firstName} {offer.postedBy.lastName} ({POSTER_LABEL[offer.posterRole].toLowerCase()})
          </small>
        </span>
      }
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="submit" form={formId} label={busy ? "Sending…" : "Send request"} icon="pi pi-send" loading={busy} disabled={!forStock && !targets.length} />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <div className="flex align-items-center justify-content-between gap-3 border-1 surface-border border-round-lg p-3 surface-ground">
          <span className="flex flex-column gap-1">
            <small className="text-color-secondary">Available</small>
            <span className="text-xl font-semibold">
              {qty(offer.available)} <span className="text-base font-normal text-color-secondary">of {qty(offer.quantity)}</span>
            </span>
          </span>
          <small className="text-color-secondary text-right line-height-3" style={{ maxWidth: "15rem" }}>
            {viewer === "BUYER"
              ? "The poster reviews your request. If they accept, it's added to your supplies for that demand at their price."
              : forStock
                ? `The ${POSTER_LABEL[offer.posterRole].toLowerCase()} reviews your request. If they accept, it's your stock at their price; list it under My stocks to sell it on.`
                : purpose === "DEMAND"
                  ? `The ${POSTER_LABEL[offer.posterRole].toLowerCase()} reviews your request. If they accept, it's a supply on your stock demand at their price; receive it into stock when it arrives.`
                  : `The ${POSTER_LABEL[offer.posterRole].toLowerCase()} reviews your request. If they accept, they're added to your order as a confirmed supplier at their price.`}
          </small>
        </div>

        {isSeller && (
          <div className="flex flex-column gap-2">
            <label>What&apos;s it for?</label>
            <SelectButton
              value={purpose}
              options={PURPOSE_OPTIONS}
              optionLabel="label"
              optionValue="value"
              allowEmpty={false}
              itemTemplate={(o: (typeof PURPOSE_OPTIONS)[number]) => (
                <span className="flex align-items-center gap-2">
                  <i className={o.icon} />
                  {o.label}
                </span>
              )}
              onChange={(e) => {
                const next = e.value as Purpose;
                setPurpose(next);
                const nextTargets = next === "ORDER" ? orderOptions : next === "DEMAND" ? demandOptions : [];
                const first = nextTargets[0];
                setKey(first?.key ?? null);
                if (next === "STOCK") {
                  setQuantity(offer.available);
                  setDate(defaultDate(undefined));
                } else if (first) {
                  setQuantity(Math.min(offer.available, first.needed));
                  setDate(defaultDate(first));
                } else setQuantity(null);
              }}
            />
          </div>
        )}

        {forStock ? null : targets.length ? (
          <div className="flex flex-column gap-2">
            <label htmlFor="offer-request-target">For which {what}?</label>
            <Dropdown
              inputId="offer-request-target"
              value={key}
              options={targets.map((t) => ({ label: `${t.label} · ${qty(t.needed)} needed`, value: t.key }))}
              onChange={(e) => {
                const t = targets.find((x) => x.key === e.value);
                setKey(e.value as string);
                if (t) {
                  setQuantity(Math.min(offer.available, t.needed));
                  setDate(defaultDate(t));
                }
              }}
            />
          </div>
        ) : (
          <p className="m-0 line-height-3" style={{ color: "var(--orange-600)" }}>
            <i className="pi pi-info-circle mr-2" />
            {!isSeller || purpose === "DEMAND"
              ? `You have no ${isSeller ? "stock " : ""}demand in ${offer.unit} that still needs supply. Add one under Supply & demand first.`
              : `You have no open order in ${offer.unit} with quantity left to assign.`}
          </p>
        )}

        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="offer-request-quantity">Quantity ({offer.unit})</label>
            <InputNumber
              inputId="offer-request-quantity"
              value={quantity}
              mode="decimal"
              maxFractionDigits={3}
              min={0}
              max={max}
              placeholder="0"
              onValueChange={(e) => setQuantity(e.value ?? null)}
              disabled={!target && !forStock}
            />
            <small className="text-color-secondary">{target || forStock ? `Up to ${qty(max)}` : " "}</small>
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="offer-request-date">Wanted on</label>
            <Calendar
              inputId="offer-request-date"
              value={date}
              onChange={(e) => setDate((e.value as Date | null) ?? null)}
              dateFormat="dd M yy"
              showIcon
              readOnlyInput
            />
            <small className="text-color-secondary">{total !== null ? `Total ${formatLkr(total)}` : " "}</small>
          </div>
        </div>
        {outside && (
          <small className="flex align-items-center gap-1 line-height-3" style={{ color: "var(--orange-600)" }}>
            <i className="pi pi-exclamation-triangle text-xs" />
            That&apos;s outside when the offer is available. You can still send it; the poster decides.
          </small>
        )}

        <div className="flex flex-column gap-2">
          <label htmlFor="offer-request-notes">Message (optional)</label>
          <InputTextarea
            id="offer-request-notes"
            value={notes}
            rows={2}
            maxLength={500}
            autoResize
            placeholder="e.g. delivery address, packing"
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </form>
    </Dialog>
  );
}
