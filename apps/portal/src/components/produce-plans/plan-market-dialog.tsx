"use client";

import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { InputNumber } from "primereact/inputnumber";
import { InputTextarea } from "primereact/inputtextarea";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import { formatLkr, type MarketRole, type ProduceOffer, type ProducePlan } from "@/lib/types";
import { AudiencePicker, PRODUCE_HINTS } from "../market/audience-picker";
import { FormErrors } from "../form-errors";
import { formatDue, formatQty } from "../supply-demand/demand-utils";

/**
 * Sell a crop before it's harvested: an offer on the market for up to the expected quantity, available from the harvest.
 * Requests work as for any offer; accepting one becomes an order you fill from the harvest.
 */
export function PlanMarketDialog({ plan, onClose, onAdded }: { plan: ProducePlan; onClose: () => void; onAdded: (o: ProduceOffer) => void }) {
  // All the crop's offers together can promise at most the expected harvest (closed ones count what they sold).
  const promised = plan.offers.reduce((n, o) => n + Math.round((o.status === "CLOSED" ? o.taken : o.quantity) * 1000), 0) / 1000;
  const headroom = Math.max(0, Math.round((plan.expectedQuantity - promised) * 1000) / 1000);
  const [quantity, setQuantity] = useState<number | null>(headroom);
  const [unitPrice, setUnitPrice] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [visibleTo, setVisibleTo] = useState<MarketRole[]>(["BUYER", "SUPPLIER"]);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "plan-market-form";

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!quantity || quantity <= 0) problems.push("Enter how much to offer.");
    else if (quantity > headroom)
      problems.push(
        promised > 0
          ? `You expect ${formatQty(plan.expectedQuantity)} ${plan.unit} and your other offers of it promise ${formatQty(promised)} ${plan.unit}; offer at most ${formatQty(headroom)} ${plan.unit}.`
          : `You expect ${formatQty(plan.expectedQuantity)} ${plan.unit}; offer that much or less.`,
      );
    if (unitPrice === null) problems.push("Enter your unit price.");
    if (!visibleTo.length) problems.push("Choose who can see it.");
    if (problems.length) return setErrors(problems);

    setBusy(true);
    setErrors([]);
    const created = await apiRequest<ProduceOffer>("POST", "/api/offers", {
      producePlanId: plan.id,
      product: plan.product,
      category: plan.category ?? undefined,
      unit: plan.unit,
      quantity,
      unitPrice,
      availableFrom: plan.harvestFrom,
      availableUntil: plan.harvestUntil ?? undefined,
      location: plan.location ?? undefined,
      notes: notes.trim() || `Growing now: ${plan.product}, harvest from ${formatDue(plan.harvestFrom, true)}.`,
    });
    if (!created.ok) {
      setBusy(false);
      return setErrors(created.errors);
    }
    const opened = await apiRequest<ProduceOffer>("PATCH", `/api/offers/${created.data.id}`, { status: "OPEN", visibleTo });
    setBusy(false);
    if (opened.ok) onAdded(opened.data);
    // Saved as a draft but couldn't go on the market: it's under My stocks → On the market, to add from there.
    else setErrors([...opened.errors, "It was saved as a draft under My stocks → On market; add it to the market from there."]);
  }

  const total = quantity && unitPrice !== null ? Math.round(quantity * unitPrice * 100) / 100 : null;

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "36rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={`Sell before harvest · ${plan.product}`}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="submit" form={formId} label={busy ? "Adding…" : "Add to market"} icon="pi pi-megaphone" loading={busy} disabled={!visibleTo.length} />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <p className="m-0 text-color-secondary line-height-3">
          Available from {formatDue(plan.harvestFrom, true)}
          {plan.harvestUntil ? ` to ${formatDue(plan.harvestUntil, true)}` : ""}, when you expect to harvest. Whoever you pick can request part of
          it now; accepting a request becomes an order you fill from the harvest.
        </p>
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="plan-offer-quantity">Quantity ({plan.unit})</label>
            <InputNumber inputId="plan-offer-quantity" value={quantity} mode="decimal" maxFractionDigits={3} min={0} onValueChange={(e) => setQuantity(e.value ?? null)} />
            <small className="text-color-secondary">You expect {formatQty(plan.expectedQuantity)} {plan.unit}</small>
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="plan-offer-price">Price (Rs. per {plan.unit})</label>
            <InputNumber
              inputId="plan-offer-price"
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
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="plan-offer-notes">Notes (optional)</label>
          <InputTextarea id="plan-offer-notes" value={notes} rows={2} maxLength={500} autoResize placeholder="e.g. variety, grade, packing" onChange={(e) => setNotes(e.target.value)} />
        </div>
        <AudiencePicker value={visibleTo} onChange={setVisibleTo} hints={PRODUCE_HINTS} />
      </form>
    </Dialog>
  );
}
