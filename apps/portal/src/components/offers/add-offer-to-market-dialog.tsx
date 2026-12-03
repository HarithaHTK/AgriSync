"use client";

import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { useState } from "react";
import { apiRequest } from "@/lib/api";
import { formatLkr, type MarketRole, type ProduceOffer } from "@/lib/types";
import { DetailList } from "../detail-list";
import { AudiencePicker, audienceLabel, capitalize, PRODUCE_HINTS } from "../market/audience-picker";
import { availabilityText, qtyOf } from "./offer-utils";

/** Confirms adding a draft from My produce to the market, choosing who sees it and showing what they'll see. */
export function AddOfferToMarketDialog({
  offer,
  posterName,
  onClose,
  onAdded,
}: {
  offer: ProduceOffer;
  posterName: string;
  onClose: () => void;
  onAdded: (offer: ProduceOffer) => void;
}) {
  const [visibleTo, setVisibleTo] = useState<MarketRole[]>(["BUYER", "SELLER", "SUPPLIER"]);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const qty = qtyOf(offer.unit);

  async function add() {
    setBusy(true);
    setErrors([]);
    const result = await apiRequest<ProduceOffer>("PATCH", `/api/offers/${offer.id}`, { status: "OPEN", visibleTo });
    setBusy(false);
    if (result.ok) onAdded(result.data);
    else setErrors(result.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "34rem" }}
      breakpoints={{ "640px": "95vw" }}
      header="Add to the market?"
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button
            type="button"
            icon="pi pi-megaphone"
            label={busy ? "Adding…" : "Add to market"}
            onClick={add}
            loading={busy}
            disabled={!visibleTo.length}
            autoFocus
          />
        </div>
      }
    >
      <div className="flex flex-column gap-3">
        {errors.map((m) => (
          <small key={m} className="app-error-text">
            {m}
          </small>
        ))}
        <AudiencePicker value={visibleTo} onChange={setVisibleTo} hints={PRODUCE_HINTS} />
        {visibleTo.length > 0 && (
          <p className="m-0 line-height-3">{capitalize(audienceLabel(visibleTo))} on AgriSync will see this produce:</p>
        )}
        <DetailList
          items={[
            { label: "Product", value: offer.category ? `${offer.product} (${offer.category})` : offer.product },
            { label: "Available", value: offer.taken > 0 ? `${qty(offer.available)} of ${qty(offer.quantity)}` : qty(offer.available) },
            { label: "Price", value: `${formatLkr(offer.unitPrice)} / ${offer.unit}` },
            { label: "Dates", value: availabilityText(offer) },
            ...(offer.location ? [{ label: "Location", value: offer.location }] : []),
            ...(offer.notes ? [{ label: "Notes", value: offer.notes }] : []),
            { label: "Posted by", value: posterName },
          ]}
        />
        <p className="m-0 line-height-3 text-color-secondary">
          They can request part of it, and you accept or reject each request. You can change who sees it, close it, or remove it
          from the market at any time. Your email isn&apos;t shown.
        </p>
      </div>
    </Dialog>
  );
}
