"use client";

import { Button } from "primereact/button";
import { Checkbox } from "primereact/checkbox";
import { Dialog } from "primereact/dialog";
import { InputNumber } from "primereact/inputnumber";
import { Message } from "primereact/message";
import { Tag } from "primereact/tag";
import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { OrderStockPlan, SellerOrder } from "@/lib/types";
import { FormErrors } from "../form-errors";
import { QUALITY_LABELS, QUALITY_SEVERITY, STATE_LABELS, STATE_SEVERITY } from "../stock/stock-utils";
import { formatDue, formatQty } from "../supply-demand/demand-utils";

const MONO = { fontFamily: "ui-monospace, Menlo, monospace" };

/**
 * Assign stock from the seller's lots to an order. The plan comes from the server (earliest best-before first, inspected
 * lots within best-before on the order's day); untick or tick batches to choose them yourself, in the order listed.
 */
export function AssignStockDialog({
  order,
  onClose,
  onAssigned,
}: {
  order: SellerOrder;
  onClose: () => void;
  onAssigned: (detail: string) => void;
}) {
  const [quantity, setQuantity] = useState<number | null>(order.unassigned);
  /** Chosen lots; null = let the plan choose (earliest best-before first). */
  const [picked, setPicked] = useState<string[] | null>(null);
  const [plan, setPlan] = useState<OrderStockPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const body = (q: number) => ({ quantity: q, ...(picked ? { lotIds: picked } : {}) });

  useEffect(() => {
    if (!quantity || quantity <= 0) return;
    let live = true;
    const t = setTimeout(async () => {
      setLoading(true);
      const result = await apiRequest<OrderStockPlan>("POST", `/api/orders/${order.id}/stock/preview`, body(quantity));
      if (!live) return;
      setLoading(false);
      if (result.ok) {
        setPlan(result.data);
        setErrors([]);
      } else setErrors(result.errors);
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [quantity, picked, order.id]);

  const inPlan = new Map((plan?.lines ?? []).map((l) => [l.lot.id, l.take]));
  const chosen = picked ?? [...inPlan.keys()];

  function toggle(id: string) {
    const next = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id];
    setPicked(next);
  }

  async function assign() {
    if (!plan || plan.covered <= 0) return;
    setBusy(true);
    // Assign what the batches cover (the server refuses a partial assignment otherwise).
    const result = await apiRequest<OrderStockPlan>("POST", `/api/orders/${order.id}/stock`, body(plan.covered));
    setBusy(false);
    if (!result.ok) return setErrors(result.errors);
    const codes = result.data.lines.map((l) => l.lot.code).join(", ");
    onAssigned(`Assigned ${formatQty(result.data.covered)} ${order.unit} from ${codes}. It's outgoing in My stocks until you deliver the order.`);
  }

  const usable = plan?.usable ?? [];

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "44rem" }}
      breakpoints={{ "960px": "90vw", "640px": "95vw" }}
      header={`Assign ${order.product} from your stock`}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button
            type="button"
            label={plan && plan.covered > 0 ? `Assign ${formatQty(plan.covered)} ${order.unit}` : "Assign"}
            icon="pi pi-check"
            onClick={assign}
            loading={busy}
            disabled={loading || !plan || plan.covered <= 0}
          />
        </div>
      }
    >
      <FormErrors errors={errors} />
      <div className="flex flex-column gap-2 mb-3">
        <label htmlFor="assign-qty" className="font-medium">
          How much ({order.unit}) · {formatQty(order.unassigned)} still not assigned
        </label>
        <InputNumber
          inputId="assign-qty"
          value={quantity}
          onValueChange={(e) => setQuantity(e.value ?? null)}
          min={0}
          max={order.unassigned}
          maxFractionDigits={3}
        />
      </div>

      {plan && plan.shortfall > 0 && plan.covered > 0 && (
        <Message
          severity="warn"
          className="w-full justify-content-start mb-3"
          text={`These batches cover ${formatQty(plan.covered)} of the ${formatQty(plan.requested)} ${order.unit}. Assign that much, and source the rest from suppliers.`}
        />
      )}
      {plan && usable.length === 0 && (
        <Message
          severity="info"
          className="w-full justify-content-start mb-3"
          text={`No checked ${order.product} in stock that stays good until ${formatDue(order.date, true)}.${
            plan.awaitingInspectionLots ? ` ${plan.awaitingInspectionLots} lot(s) still need their quality check.` : ""
          }`}
        />
      )}

      {usable.length > 0 && (
        <>
          <p className="mt-0 mb-2 text-color-secondary line-height-3">
            {picked ? "Your chosen batches, used in the order you ticked them." : "Smallest batch first, so big batches stay whole. Tick or untick to choose."}
          </p>
          <div className="flex flex-column gap-2">
            {usable.map((lot) => {
              const take = inPlan.get(lot.id);
              return (
                <label
                  key={lot.id}
                  className="flex align-items-center gap-3 p-2 border-1 surface-border border-round cursor-pointer"
                  htmlFor={`lot-${lot.id}`}
                >
                  <Checkbox inputId={`lot-${lot.id}`} checked={chosen.includes(lot.id)} onChange={() => toggle(lot.id)} />
                  <span className="flex flex-column gap-1 flex-1">
                    <span className="flex align-items-center gap-2 flex-wrap">
                      <strong style={MONO}>{lot.code}</strong>
                      {lot.quality && <Tag value={QUALITY_LABELS[lot.quality]} severity={QUALITY_SEVERITY[lot.quality]} />}
                      <Tag value={STATE_LABELS[lot.state]} severity={STATE_SEVERITY[lot.state]} />
                    </span>
                    <small className="text-color-secondary">
                      {formatQty(lot.remaining)} {lot.unit} left · {lot.supplierName}
                      {lot.bestBefore ? ` · best before ${formatDue(lot.bestBefore, true)}` : ""}
                    </small>
                  </span>
                  <span className="font-medium white-space-nowrap">{take ? `Take ${formatQty(take)} ${lot.unit}` : ""}</span>
                </label>
              );
            })}
          </div>
          {picked && (
            <Button type="button" label="Back to earliest best-before first" icon="pi pi-replay" size="small" text className="mt-2" onClick={() => setPicked(null)} />
          )}
        </>
      )}
    </Dialog>
  );
}
