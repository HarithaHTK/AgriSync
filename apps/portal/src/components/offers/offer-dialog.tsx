"use client";

import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import { CONSUMPTION_UNITS, formatLkr, type OfferRequest, type ProduceOffer } from "@/lib/types";
import { fromIsoDate, toIsoDate } from "../consumption/period-dates";
import { FormErrors } from "../form-errors";
import { formatQty } from "../supply-demand/demand-utils";

const UNIT_OPTIONS = CONSUMPTION_UNITS.map((u) => ({ label: u, value: u }));

/** Add produce you have to the market, or change one of your offers. */
export function OfferDialog({
  offer,
  fromRequest,
  onClose,
  onSaved,
}: {
  /** Editing this offer; omitted to publish a new one. */
  offer?: ProduceOffer;
  /** Publishing stock bought for yourself: prefills it and links the new offer to that purchase. */
  fromRequest?: OfferRequest;
  onClose: () => void;
  onSaved: (o: ProduceOffer) => void;
}) {
  const [product, setProduct] = useState(offer?.product ?? fromRequest?.product ?? "");
  const [category, setCategory] = useState(offer?.category ?? "");
  const [unit, setUnit] = useState(offer?.unit ?? fromRequest?.unit ?? "kg");
  const [quantity, setQuantity] = useState<number | null>(offer?.quantity ?? fromRequest?.quantity ?? null);
  const [unitPrice, setUnitPrice] = useState<number | null>(offer?.unitPrice ?? null);
  const [from, setFrom] = useState<Date | null>(offer ? fromIsoDate(offer.availableFrom) : new Date());
  const [until, setUntil] = useState<Date | null>(offer?.availableUntil ? fromIsoDate(offer.availableUntil) : null);
  const [location, setLocation] = useState(offer?.location ?? "");
  const [notes, setNotes] = useState(offer?.notes ?? "");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "offer-form";
  const taken = offer?.taken ?? 0;
  /** The unit is fixed once anyone has requested the offer, so requests keep matching it (and stock keeps its bought unit). */
  /** Posted from a stock lot: product, unit and quantity were set aside from the lot and change only from My stocks. */
  const fromLot = offer?.fromLot ?? null;
  const unitLocked = !!offer?.requests.length || !!fromRequest || !!fromLot;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!product.trim()) problems.push("Enter the product.");
    if (!quantity || quantity <= 0) problems.push("Enter how much you have.");
    else if (quantity < taken) problems.push(`${formatQty(taken)} ${unit} is already taken; the quantity can't go below that.`);
    else if (fromRequest && quantity > fromRequest.quantity) problems.push(`You bought ${formatQty(fromRequest.quantity)} ${unit}; list that much or less.`);
    if (unitPrice === null) problems.push("Enter your unit price.");
    if (!from) problems.push("Choose the first day it's available.");
    if (from && until && toIsoDate(until) < toIsoDate(from)) problems.push("Available until can't be before available from.");
    if (problems.length) return setErrors(problems);

    setBusy(true);
    setErrors([]);
    const body = {
      ...(fromLot ? {} : { product: product.trim() }),
      category: category.trim(),
      ...(unitLocked && offer ? {} : { unit }),
      ...(fromRequest ? { fromRequestId: fromRequest.id } : {}),
      ...(fromLot ? {} : { quantity }),
      unitPrice,
      availableFrom: toIsoDate(from!),
      availableUntil: until ? toIsoDate(until) : offer ? null : undefined,
      location: location.trim(),
      notes: notes.trim(),
    };
    const result = offer
      ? await apiRequest<ProduceOffer>("PATCH", `/api/offers/${offer.id}`, body)
      : await apiRequest<ProduceOffer>("POST", "/api/offers", body);
    setBusy(false);
    if (result.ok) onSaved(result.data);
    else setErrors(result.errors);
  }

  const total = quantity && unitPrice !== null ? Math.round(quantity * unitPrice * 100) / 100 : null;

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "38rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={offer ? `Edit offer · ${offer.product}` : fromRequest ? `List as my stock · ${fromRequest.product}` : "Add produce"}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button
            type="submit"
            form={formId}
            label={busy ? "Saving…" : offer ? "Save changes" : "Save"}
            icon={offer ? "pi pi-check" : "pi pi-megaphone"}
            loading={busy}
          />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        {fromRequest && (
          <p className="m-0 text-color-secondary line-height-3">
            You bought {formatQty(fromRequest.quantity)} {fromRequest.unit} from {fromRequest.poster.firstName} {fromRequest.poster.lastName} at{" "}
            {formatLkr(fromRequest.unitPrice)} / {fromRequest.unit}. Set your own price; it's saved to My stocks, and you add it to the market when you're ready.
          </p>
        )}
        {!offer && !fromRequest && (
          <p className="m-0 text-color-secondary line-height-3">
            It&apos;s saved to My stocks first; add it to the market from there when you&apos;re ready. Then buyers (and, for
            suppliers, sellers) see it and request part of it. You accept or reject each request; accepting one becomes an order
            for you.
          </p>
        )}
        <div className="grid">
          <div className="col-12 sm:col-7 flex flex-column gap-2">
            <label htmlFor="offer-product">Product</label>
            <InputText id="offer-product" value={product} maxLength={100} placeholder="e.g. Tomatoes" onChange={(e) => setProduct(e.target.value)} disabled={!!fromLot} />
          </div>
          <div className="col-12 sm:col-5 flex flex-column gap-2">
            <label htmlFor="offer-category">Category (optional)</label>
            <InputText id="offer-category" value={category} maxLength={60} placeholder="e.g. Vegetables" onChange={(e) => setCategory(e.target.value)} />
          </div>
          <div className="col-12 sm:col-4 flex flex-column gap-2">
            <label htmlFor="offer-quantity">Quantity</label>
            <InputNumber
              inputId="offer-quantity"
              value={quantity}
              mode="decimal"
              maxFractionDigits={3}
              min={0}
              placeholder="0"
              onValueChange={(e) => setQuantity(e.value ?? null)}
              disabled={!!fromLot}
            />
            {fromLot ? (
              <small className="text-color-secondary">Set aside from {fromLot.code}. To change it, take it back and post again.</small>
            ) : (
              taken > 0 && <small className="text-color-secondary">{formatQty(taken)} {unit} already taken</small>
            )}
          </div>
          <div className="col-12 sm:col-3 flex flex-column gap-2">
            <label htmlFor="offer-unit">Unit</label>
            <Dropdown inputId="offer-unit" value={unit} options={UNIT_OPTIONS} onChange={(e) => setUnit(e.value as string)} disabled={unitLocked} />
          </div>
          <div className="col-12 sm:col-5 flex flex-column gap-2">
            <label htmlFor="offer-price">Price (Rs. per {unit})</label>
            <InputNumber
              inputId="offer-price"
              value={unitPrice}
              mode="decimal"
              minFractionDigits={2}
              maxFractionDigits={2}
              min={0}
              placeholder="0.00"
              onValueChange={(e) => setUnitPrice(e.value ?? null)}
            />
            <small className="text-color-secondary">{total !== null ? `All of it: ${formatLkr(total)}` : " "}</small>
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="offer-from">Available from</label>
            <Calendar inputId="offer-from" value={from} onChange={(e) => setFrom((e.value as Date | null) ?? null)} dateFormat="dd M yy" showIcon readOnlyInput />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="offer-until">Available until (optional)</label>
            <Calendar
              inputId="offer-until"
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
          <label htmlFor="offer-location">Location (optional)</label>
          <InputText id="offer-location" value={location} maxLength={100} placeholder="e.g. Dambulla" onChange={(e) => setLocation(e.target.value)} />
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="offer-notes">Notes (optional)</label>
          <InputTextarea
            id="offer-notes"
            value={notes}
            rows={2}
            maxLength={500}
            autoResize
            placeholder="e.g. grade, packing, delivery"
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </form>
    </Dialog>
  );
}
