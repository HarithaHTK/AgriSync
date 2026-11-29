"use client";

import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { InputTextarea } from "primereact/inputtextarea";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import { type FeedPost, formatLkr, PERIOD_LABELS, type SupplyRequest } from "@/lib/types";
import { formatPeriod, fromIsoDate, toIsoDate } from "../consumption/period-dates";
import { FormErrors } from "../form-errors";
import { formatDue, formatQty } from "../supply-demand/demand-utils";

/** A seller asks to supply part of a feed post. The buyer reviews it before anything reaches their supplies. */
export function SupplyRequestDialog({
  post,
  takenPortionIds,
  onClose,
  onSent,
}: {
  post: FeedPost;
  /** Portions the seller already has a pending request for. */
  takenPortionIds: string[];
  onClose: () => void;
  onSent: (r: SupplyRequest) => void;
}) {
  const usesPortions = post.fulfillment === "PORTIONS";
  const openPortions = post.portions.filter((p) => p.remaining > 0 && !takenPortionIds.includes(p.id));
  const [portionId, setPortionId] = useState<string | null>(usesPortions ? (openPortions[0]?.id ?? null) : null);
  const portion = post.portions.find((p) => p.id === portionId);
  /** What the post (or chosen portion) still needs: the most a seller can request. */
  const max = usesPortions ? (portion?.remaining ?? 0) : post.remaining;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const periodStart = fromIsoDate(post.periodStart);
  const minDate = periodStart > today ? periodStart : today;
  const maxDate = fromIsoDate(portion?.dueDate ?? post.periodEnd);

  const [quantity, setQuantity] = useState<number | null>(max > 0 ? max : null);
  const [unitPrice, setUnitPrice] = useState<number | null>(null);
  const [date, setDate] = useState<Date | null>(minDate <= maxDate ? minDate : null);
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "supply-request-form";
  const qty = (n: number) => `${formatQty(n)} ${post.unit}`;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (usesPortions && !portionId) problems.push("Choose which portion you'd supply.");
    if (!quantity || quantity <= 0) problems.push("Enter how much you can supply.");
    else if (quantity > max) problems.push(`The buyer still needs ${qty(max)}; request that much or less.`);
    if (unitPrice === null) problems.push("Enter your unit price.");
    if (!date) problems.push("Choose the day you'd deliver.");
    if (problems.length) return setErrors(problems);

    setBusy(true);
    setErrors([]);
    const result = await apiRequest<SupplyRequest>("POST", "/api/supply-requests", {
      postId: post.id,
      ...(usesPortions ? { portionId } : {}),
      quantity,
      unitPrice,
      date: toIsoDate(date!),
      notes: notes.trim(),
    });
    setBusy(false);
    if (result.ok) onSent(result.data);
    else setErrors(result.errors);
  }

  const total = quantity && unitPrice !== null ? Math.round(quantity * unitPrice * 100) / 100 : null;

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "36rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={
        <span className="flex flex-column gap-1">
          <span>Request to supply · {post.product}</span>
          <small className="text-color-secondary font-normal">
            {PERIOD_LABELS[post.period]} · {formatPeriod(post)} · for {post.buyer.firstName} {post.buyer.lastName}
          </small>
        </span>
      }
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="submit" form={formId} label={busy ? "Sending…" : "Send request"} icon="pi pi-send" loading={busy} />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <div className="flex align-items-center justify-content-between gap-3 border-1 surface-border border-round-lg p-3 surface-ground">
          <span className="flex flex-column gap-1">
            <small className="text-color-secondary">{usesPortions && portion ? `Portion due ${formatDue(portion.dueDate)}` : "Still needed"}</small>
            <span className="text-xl font-semibold">
              {qty(max)}{" "}
              <span className="text-base font-normal text-color-secondary">of {qty(usesPortions && portion ? portion.quantity : post.quantity)}</span>
            </span>
          </span>
          <small className="text-color-secondary text-right line-height-3" style={{ maxWidth: "14rem" }}>
            The buyer reviews your request. If they accept, it&apos;s added to their supplies.
          </small>
        </div>

        {usesPortions && (
          <div className="flex flex-column gap-2">
            <label htmlFor="request-portion">Which portion can you supply?</label>
            <Dropdown
              inputId="request-portion"
              value={portionId}
              options={post.portions.map((p) => ({
                label: `Due ${formatDue(p.dueDate)} · ${
                  takenPortionIds.includes(p.id) ? "you already requested" : p.remaining > 0 ? `${qty(p.remaining)} needed` : "nothing needed"
                }`,
                value: p.id,
                disabled: p.remaining <= 0 || takenPortionIds.includes(p.id),
              }))}
              placeholder="Choose a portion"
              onChange={(e) => {
                const p = post.portions.find((x) => x.id === e.value);
                setPortionId(e.value as string);
                if (p) {
                  setQuantity(p.remaining || null);
                  const due = fromIsoDate(p.dueDate);
                  if (date && date > due) setDate(due >= minDate ? due : null);
                }
              }}
            />
          </div>
        )}

        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="request-quantity">Quantity ({post.unit})</label>
            <InputNumber
              inputId="request-quantity"
              value={quantity}
              mode="decimal"
              maxFractionDigits={3}
              min={0}
              max={max}
              placeholder="0"
              onValueChange={(e) => setQuantity(e.value ?? null)}
            />
            <small className="text-color-secondary">Up to {qty(max)}</small>
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="request-price">Your price (Rs. per {post.unit})</label>
            <InputNumber
              inputId="request-price"
              value={unitPrice}
              mode="decimal"
              minFractionDigits={2}
              maxFractionDigits={2}
              min={0}
              placeholder="0.00"
              onValueChange={(e) => setUnitPrice(e.value ?? null)}
            />
            <small className="text-color-secondary">{total !== null ? `Total ${formatLkr(total)}` : " "}</small>
          </div>
        </div>

        <div className="flex flex-column gap-2">
          <label htmlFor="request-date">Delivery date</label>
          <Calendar
            inputId="request-date"
            value={date}
            onChange={(e) => setDate((e.value as Date | null) ?? null)}
            dateFormat="dd M yy"
            minDate={minDate}
            maxDate={maxDate}
            showIcon
            readOnlyInput
          />
          <small className="text-color-secondary">
            {usesPortions && portion ? `By ${formatDue(portion.dueDate, true)}, when this portion is needed.` : `Within ${formatPeriod(post)}.`}
          </small>
        </div>

        <div className="flex flex-column gap-2">
          <label htmlFor="request-notes">Message to the buyer (optional)</label>
          <InputTextarea
            id="request-notes"
            value={notes}
            rows={2}
            maxLength={500}
            autoResize
            placeholder="e.g. grade, packing, delivery details"
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </form>
    </Dialog>
  );
}
