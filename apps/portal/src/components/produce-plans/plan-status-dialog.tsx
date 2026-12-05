"use client";

import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Dialog } from "primereact/dialog";
import { InputNumber } from "primereact/inputnumber";
import { InputText } from "primereact/inputtext";
import { SelectButton } from "primereact/selectbutton";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { ProducePlan, ProducePlanStatus } from "@/lib/types";
import { toIsoDate } from "../consumption/period-dates";
import { FormErrors } from "../form-errors";
import { formatQty } from "../supply-demand/demand-utils";
import { openOffers, PLAN_STATUS_LABELS } from "./plan-utils";

const ORDER: ProducePlanStatus[] = ["PLANNED", "PLANTED", "GROWING", "HARVESTED", "FAILED"];

/** The next step from where the crop is: planted after planned, growing after planted, harvested after growing. */
const nextOf = (s: ProducePlanStatus): ProducePlanStatus => (s === "PLANNED" ? "PLANTED" : s === "PLANTED" ? "GROWING" : "HARVESTED");

/**
 * Update where a crop is. HARVESTED asks how much came in and puts it into stock as a new lot; FAILED takes its offers off
 * the market.
 */
export function PlanStatusDialog({ plan, onClose, onSaved }: { plan: ProducePlan; onClose: () => void; onSaved: (p: ProducePlan) => void }) {
  const [status, setStatus] = useState<ProducePlanStatus>(plan.status === "FAILED" ? "GROWING" : nextOf(plan.status));
  const [note, setNote] = useState("");
  const [date, setDate] = useState<Date | null>(new Date());
  const [harvested, setHarvested] = useState<number | null>(plan.expectedQuantity);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "plan-status-form";
  const options = ORDER.filter((s) => s !== plan.status).map((s) => ({ label: PLAN_STATUS_LABELS[s], value: s }));
  const onMarket = openOffers(plan);
  /** Already sold before harvest (accepted requests on its offers). */
  const committed = plan.committed ?? 0;
  const short = status === "HARVESTED" && harvested !== null && harvested < committed;
  const [confirmShort, setConfirmShort] = useState(false);
  const datedLabel = status === "PLANTED" ? "Planted on" : status === "HARVESTED" ? "Harvested on" : null;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status === "HARVESTED" && (!harvested || harvested <= 0)) return setErrors(["Enter how much you harvested."]);
    if (short && !confirmShort) return setErrors([`You sold ${formatQty(committed)} ${plan.unit} before harvest. Tick the box to confirm the shortfall.`]);
    setBusy(true);
    setErrors([]);
    const result = await apiRequest<ProducePlan>("POST", `/api/produce-plans/${plan.id}/status`, {
      status,
      note: note.trim() || undefined,
      ...(datedLabel && date ? { date: toIsoDate(date) } : {}),
      ...(status === "HARVESTED" ? { harvestedQuantity: harvested, ...(short ? { confirmShortfall: true } : {}) } : {}),
    });
    setBusy(false);
    if (result.ok) onSaved(result.data);
    else setErrors(result.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "34rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={`Update crop · ${plan.product}`}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button
            type="submit"
            form={formId}
            label={busy ? "Saving…" : status === "HARVESTED" ? "Harvest into stock" : "Update"}
            icon={status === "HARVESTED" ? "pi pi-box" : "pi pi-check"}
            severity={status === "FAILED" ? "danger" : undefined}
            loading={busy}
          />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <p className="m-0 text-color-secondary">Now: {PLAN_STATUS_LABELS[plan.status]}{plan.statusNote ? ` · ${plan.statusNote}` : ""}</p>
        <SelectButton value={status} options={options} allowEmpty={false} onChange={(e) => setStatus(e.value as ProducePlanStatus)} aria-label="New status" />
        {status === "HARVESTED" && (
          <div className="flex flex-column gap-2">
            <label htmlFor="plan-harvested">Harvested ({plan.unit})</label>
            <InputNumber inputId="plan-harvested" value={harvested} mode="decimal" maxFractionDigits={3} min={0} onValueChange={(e) => setHarvested(e.value ?? null)} />
            <small className="text-color-secondary line-height-3">
              You expected {formatQty(plan.expectedQuantity)} {plan.unit}. It goes into My stocks → In stock as a new lot, ready for its quality
              check and your orders. This can&apos;t be undone here.
              {committed > 0 && ` You already sold ${formatQty(committed)} ${plan.unit} of it before harvest; its offers close now and those orders are filled from the lot.`}
            </small>
            {short && (
              <div className="flex align-items-start gap-2 p-2 border-1 border-orange-300 border-round">
                <input id="plan-confirm-short" type="checkbox" checked={confirmShort} onChange={(e) => setConfirmShort(e.target.checked)} className="mt-1" />
                <label htmlFor="plan-confirm-short" className="text-orange-500 line-height-3 text-sm">
                  This is {formatQty(committed - (harvested ?? 0))} {plan.unit} less than you sold before harvest. I confirm the shortfall;
                  my buyers will see their deals are at risk.
                </label>
              </div>
            )}
          </div>
        )}
        {datedLabel && (
          <div className="flex flex-column gap-2">
            <label htmlFor="plan-date">{datedLabel}</label>
            <Calendar inputId="plan-date" value={date} onChange={(e) => setDate((e.value as Date | null) ?? null)} dateFormat="dd M yy" showIcon readOnlyInput />
          </div>
        )}
        {status === "FAILED" && onMarket.length > 0 && (
          <small className="text-orange-500 line-height-3">
            Its offer{onMarket.length === 1 ? "" : "s"} on the market will close and pending requests are cancelled. Requests you already
            accepted stay as orders; fill them from other stock or cancel them.
          </small>
        )}
        <div className="flex flex-column gap-2">
          <label htmlFor="plan-note">Note (optional)</label>
          <InputText id="plan-note" value={note} maxLength={200} placeholder="e.g. flowering, first pick next week" onChange={(e) => setNote(e.target.value)} />
        </div>
      </form>
    </Dialog>
  );
}
