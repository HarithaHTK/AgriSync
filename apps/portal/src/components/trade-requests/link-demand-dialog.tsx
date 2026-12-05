"use client";

import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { SelectButton } from "primereact/selectbutton";
import { useState } from "react";
import { apiRequest } from "@/lib/api";
import type { Demand, SellerOrder } from "@/lib/types";
import { FormErrors } from "../form-errors";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { demandChoices } from "./trade-request-dialog";

type Target = "ORDER" | "DEMAND" | "STOCK";

/**
 * Says which demand a buying request is for. Pending: change its target (an order, a stock demand or your stock).
 * Accepted for your stock and not received yet: link it to an order (a supplier piece) or a stock demand (a supply).
 */
export function LinkDemandDialog({
  kind,
  request,
  orders,
  demands,
  onClose,
  onDone,
}: {
  /** OFFER: a request on a market offer. TRADE: an off-market request. */
  kind: "OFFER" | "TRADE";
  request: { id: string; product: string; unit: string; quantity: number; status: string };
  orders: SellerOrder[];
  demands: Demand[];
  onClose: () => void;
  onDone: (detail: string) => void;
}) {
  const pending = request.status === "PENDING";
  const options: { label: string; value: Target }[] = [
    { label: "An order", value: "ORDER" },
    { label: "A stock demand", value: "DEMAND" },
    ...(pending ? [{ label: "My stock", value: "STOCK" as const }] : []),
  ];
  const orderOptions = orders
    .filter((o) => (o.status === "IN_PROGRESS" || o.status === "READY") && o.unit === request.unit && o.unassigned > 0)
    .map((o) => ({ label: `${o.product} for ${o.buyerName} · ${formatQty(o.unassigned)} ${o.unit} to assign · deliver ${formatDue(o.date)}`, value: o.id }));
  const demandOptions = demandChoices(demands, request.unit);
  const [target, setTarget] = useState<Target>(orderOptions.length ? "ORDER" : "DEMAND");
  const [orderId, setOrderId] = useState<string | null>(orderOptions[0]?.value ?? null);
  const [demandKey, setDemandKey] = useState<string | null>(demandOptions[0]?.value ?? null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  async function save() {
    if (target === "ORDER" && !orderId) return setErrors(["Choose an order."]);
    if (target === "DEMAND" && !demandKey) return setErrors(["Choose a stock demand."]);
    const [demandId, portionId] = (demandKey ?? "").split(":");
    const body =
      target === "ORDER"
        ? kind === "TRADE" && pending
          ? { targetOrderId: orderId }
          : { orderId }
        : target === "DEMAND"
          ? { demandId, ...(portionId ? { portionId } : {}) }
          : { forStock: true };
    const path = pending
      ? kind === "OFFER"
        ? `/api/offer-requests/${request.id}/target`
        : `/api/trade-requests/${request.id}`
      : `/api/${kind === "OFFER" ? "offer-requests" : "trade-requests"}/${request.id}/link`;
    setBusy(true);
    setErrors([]);
    const result = await apiRequest(pending ? "PATCH" : "POST", path, body);
    setBusy(false);
    if (!result.ok) return setErrors(result.errors);
    onDone(
      target === "STOCK"
        ? `Your request for ${request.product} is now for your stock.`
        : pending
          ? `Your request for ${request.product} is now for that ${target === "ORDER" ? "order" : "stock demand"}.`
          : target === "ORDER"
            ? `Linked: it's now a supplier piece of that order.`
            : `Linked: it's now a supply on that stock demand. Receive it under My stocks → Incoming.`,
    );
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "34rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={`What is ${formatQty(request.quantity)} ${request.unit} of ${request.product} for?`}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="button" label={pending ? "Save" : "Link"} icon="pi pi-link" onClick={save} loading={busy} />
        </div>
      }
    >
      <FormErrors errors={errors} />
      <p className="mt-0 line-height-3 text-color-secondary">
        {pending
          ? "Change what this request is for. It's checked again like a new request."
          : "Already accepted for your stock and not received yet. Link it to an order (it becomes a supplier piece) or a stock demand (it becomes a supply)."}
      </p>
      <SelectButton value={target} options={options} optionLabel="label" optionValue="value" allowEmpty={false} onChange={(e) => setTarget(e.value as Target)} className="mb-3" />
      {target === "ORDER" && (
        <Dropdown
          value={orderId}
          options={orderOptions}
          onChange={(e) => setOrderId(e.value as string)}
          placeholder="Choose an open order"
          emptyMessage={`No open orders in ${request.unit} with something left to assign.`}
          className="w-full"
          filter
        />
      )}
      {target === "DEMAND" && (
        <Dropdown
          value={demandKey}
          options={demandOptions}
          onChange={(e) => setDemandKey(e.value as string)}
          placeholder="Choose a stock demand"
          emptyMessage={`No stock demands in ${request.unit} still needing supply. Add one under Supply & demand.`}
          className="w-full"
          filter
        />
      )}
    </Dialog>
  );
}
