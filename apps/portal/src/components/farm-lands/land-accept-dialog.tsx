"use client";

import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Dialog } from "primereact/dialog";
import { InputNumber } from "primereact/inputnumber";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import { formatLkr, type LandRequest } from "@/lib/types";
import { fromIsoDate, toIsoDate } from "../consumption/period-dates";
import { FormErrors } from "../form-errors";
import { formatDue, formatQty } from "../supply-demand/demand-utils";

/**
 * Accept a request for land: say when you'll grow it. The crop is planned on the land under My produce, already sold
 * to the requester; from then on it's like any crop sold before harvest.
 */
export function LandAcceptDialog({
  request,
  availableFrom,
  onClose,
  onAccepted,
}: {
  request: LandRequest;
  /** When the land is free, the earliest the crop can start. */
  availableFrom: string | null;
  onClose: () => void;
  onAccepted: (r: LandRequest) => void;
}) {
  const [expected, setExpected] = useState<number | null>(request.quantity);
  const [planting, setPlanting] = useState<Date | null>(null);
  const [from, setFrom] = useState<Date | null>(fromIsoDate(request.neededBy));
  const [until, setUntil] = useState<Date | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "land-accept-form";
  const minStart = availableFrom ? fromIsoDate(availableFrom) : undefined;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!expected || expected < request.quantity) problems.push(`Expect to harvest at least the ${formatQty(request.quantity)} ${request.unit} asked for.`);
    if (!from) problems.push("Choose when you expect to start harvesting.");
    if (from && planting && toIsoDate(planting) > toIsoDate(from)) problems.push("The harvest can't start before it's planted.");
    if (from && until && toIsoDate(until) < toIsoDate(from)) problems.push("The harvest can't end before it starts.");
    if (problems.length) return setErrors(problems);

    setBusy(true);
    setErrors([]);
    const result = await apiRequest<LandRequest>("POST", `/api/land-requests/${request.id}/accept`, {
      expectedQuantity: expected,
      plantingDate: planting ? toIsoDate(planting) : null,
      harvestFrom: toIsoDate(from!),
      harvestUntil: until ? toIsoDate(until) : null,
    });
    setBusy(false);
    if (result.ok) onAccepted(result.data);
    else setErrors(result.errors);
  }

  const late = from !== null && toIsoDate(from) > request.neededBy;

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "36rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={
        <span className="flex flex-column gap-1">
          <span>
            Grow {request.product} on {request.landName}
          </span>
          <small className="text-color-secondary font-normal">
            {formatQty(request.quantity)} {request.unit} at {formatLkr(request.unitPrice)} / {request.unit} for {request.requester.firstName}{" "}
            {request.requester.lastName}, needed by {formatDue(request.neededBy, true)}
          </small>
        </span>
      }
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="submit" form={formId} label={busy ? "Accepting…" : "Accept and plan crop"} icon="pi pi-check" loading={busy} />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <p className="m-0 text-color-secondary line-height-3">
          The crop is added to your plans under My produce, with {formatQty(request.quantity)} {request.unit} already sold to the requester. You
          fill their order from the harvest. If you expect more, you can sell the rest before harvest too.
        </p>
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="land-accept-expected">Expected harvest ({request.unit})</label>
            <InputNumber
              inputId="land-accept-expected"
              value={expected}
              mode="decimal"
              maxFractionDigits={3}
              min={0}
              onValueChange={(e) => setExpected(e.value ?? null)}
            />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="land-accept-planting">Planting (optional)</label>
            <Calendar
              inputId="land-accept-planting"
              value={planting}
              onChange={(e) => setPlanting((e.value as Date | null) ?? null)}
              dateFormat="dd M yy"
              showIcon
              showButtonBar
              readOnlyInput
              minDate={minStart}
            />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="land-accept-from">Harvest from</label>
            <Calendar
              inputId="land-accept-from"
              value={from}
              onChange={(e) => setFrom((e.value as Date | null) ?? null)}
              dateFormat="dd M yy"
              showIcon
              readOnlyInput
              minDate={planting ?? minStart}
            />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="land-accept-until">Harvest until (optional)</label>
            <Calendar
              inputId="land-accept-until"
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
        {late && (
          <small className="flex align-items-center gap-1 line-height-3" style={{ color: "var(--orange-600)" }}>
            <i className="pi pi-exclamation-triangle text-xs" />
            That&apos;s after the day they need it. Delivery moves to your harvest; let them know.
          </small>
        )}
      </form>
    </Dialog>
  );
}
