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

/**
 * A seller or supplier asks to supply part of a feed post. The buyer (or, for an order post, the seller) reviews it
 * before anything reaches their records.
 */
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
  /** Who reviews the request: the seller or supplier for an order post, otherwise the buyer. */
  const party = post.source === "SELLER" ? "seller" : post.source === "SUPPLIER" ? "supplier" : "buyer";
  /** The delivery date starts on the portion's day (or the period's first day); the seller can pick any other day. */
  const defaultDateFor = (iso: string) => fromIsoDate(iso);

  // Portions are keyed by their day (unique within a demand), so the choice never depends on the id alone.
  const taken = (p: FeedPost["portions"][number]) => !!p.id && takenPortionIds.includes(p.id);
  const firstOpen = post.portions.find((p) => p.remaining > 0 && !taken(p));
  const [portionDay, setPortionDay] = useState<string | null>(usesPortions ? (firstOpen?.dueDate ?? null) : null);
  const portion = post.portions.find((p) => p.dueDate === portionDay);
  /** What the post (or chosen portion) still needs: the most a seller can request. */
  const max = usesPortions ? (portion?.remaining ?? 0) : post.remaining;

  const [quantity, setQuantity] = useState<number | null>(max > 0 ? max : null);
  const [unitPrice, setUnitPrice] = useState<number | null>(null);
  const [date, setDate] = useState<Date | null>(() =>
    portion ? defaultDateFor(portion.dueDate) : defaultDateFor(post.dueDate ?? post.periodStart),
  );
  /** Soft hint when the chosen day is after the portion's (or order's) day or the period: allowed, the reviewer decides. */
  const lateFor = portion?.dueDate ?? post.dueDate ?? post.periodEnd;
  const late = date !== null && toIsoDate(date) > lateFor;
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "supply-request-form";
  const qty = (n: number) => `${formatQty(n)} ${post.unit}`;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (usesPortions && !portion) problems.push("Choose which portion you'd supply.");
    else if (usesPortions && !portion?.id) problems.push("This post is out of date. Refresh the page and try again.");
    if (!quantity || quantity <= 0) problems.push("Enter how much you can supply.");
    else if (quantity > max) problems.push(`The ${party} still needs ${qty(max)}; request that much or less.`);
    if (unitPrice === null) problems.push("Enter your unit price.");
    if (!date) problems.push("Choose the day you'd deliver.");
    if (problems.length) return setErrors(problems);

    setBusy(true);
    setErrors([]);
    const result = await apiRequest<SupplyRequest>("POST", "/api/supply-requests", {
      postId: post.id,
      ...(usesPortions ? { portionId: portion?.id } : {}),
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
            {PERIOD_LABELS[post.period]} · {formatPeriod(post)} · for {post.postedBy.firstName} {post.postedBy.lastName}{party !== "buyer" ? ` (${party})` : ""}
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
            {party !== "buyer"
              ? `The ${party} reviews your request. If they accept, you're added to their order as a supplier.`
              : "The buyer reviews your request. If they accept, it's added to their supplies and becomes an order for you."}
          </small>
        </div>

        {usesPortions && (
          <div className="flex flex-column gap-2">
            <label htmlFor="request-portion">Which portion can you supply?</label>
            <Dropdown
              inputId="request-portion"
              value={portionDay}
              options={post.portions.map((p) => ({
                label: `Due ${formatDue(p.dueDate)} · ${
                  taken(p) ? "you already requested" : p.remaining > 0 ? `${qty(p.remaining)} needed` : "nothing needed"
                }`,
                value: p.dueDate,
                disabled: p.remaining <= 0 || taken(p),
              }))}
              placeholder="Choose a portion"
              onChange={(e) => {
                const p = post.portions.find((x) => x.dueDate === e.value);
                setPortionDay(e.value as string);
                if (p) {
                  setQuantity(p.remaining || null);
                  setDate(defaultDateFor(p.dueDate));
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
            showIcon
            readOnlyInput
          />
          {late ? (
            <small className="flex align-items-center gap-1 line-height-3" style={{ color: "var(--orange-600)" }}>
              <i className="pi pi-exclamation-triangle text-xs" />
              {portion
                ? `That's after this portion is needed (${formatDue(portion.dueDate, true)}). You can still send it; the buyer decides.`
                : post.dueDate
                  ? `That's after the ${party} needs it (${formatDue(post.dueDate, true)}). You can still send it; the ${party} decides.`
                  : `That's after the demand's period (${formatPeriod(post)}). You can still send it; the buyer decides.`}
            </small>
          ) : (
            <small className="text-color-secondary">
              {portion
                ? `This portion is needed by ${formatDue(portion.dueDate, true)}. Choose another day if that suits you better.`
                : post.dueDate
                  ? `The ${party} needs it by ${formatDue(post.dueDate, true)}. Choose another day if that suits you better.`
                  : `Needed within ${formatPeriod(post)}. Choose another day if that suits you better.`}
            </small>
          )}
        </div>

        <div className="flex flex-column gap-2">
          <label htmlFor="request-notes">Message to the {party} (optional)</label>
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
