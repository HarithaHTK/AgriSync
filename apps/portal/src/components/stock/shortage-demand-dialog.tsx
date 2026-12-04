"use client";

import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { InputNumber } from "primereact/inputnumber";
import { InputTextarea } from "primereact/inputtextarea";
import { Message } from "primereact/message";
import { SelectButton } from "primereact/selectbutton";
import { useState } from "react";
import { apiRequest } from "@/lib/api";
import type { AllocationPlan, Demand, FeedPost, MarketRole } from "@/lib/types";
import { FormErrors } from "../form-errors";
import { AudiencePicker, audienceLabel } from "../market/audience-picker";
import { formatDue, formatQty } from "../supply-demand/demand-utils";

type Mode = "DEMAND" | "PUBLISH";
const MODES: { label: string; value: Mode; icon: string }[] = [
  { label: "Add as demand", value: "DEMAND", icon: "pi pi-plus-circle" },
  { label: "Add and publish to market", value: "PUBLISH", icon: "pi pi-megaphone" },
];

/** What happened, for the page's toast. `warn` when the demand was added but couldn't be published. */
export interface ShortageResult {
  severity: "success" | "warn";
  summary: string;
  detail: string;
}

/**
 * Turns a shortage in the release plan into a demand for the needed day (daily, at once), and optionally publishes it
 * to the market so sellers and suppliers can offer to supply it.
 */
export function ShortageDemandDialog({
  plan,
  productId,
  defaultQuantity,
  onClose,
  onDone,
}: {
  plan: AllocationPlan;
  productId: string;
  /** What's still uncovered, or the whole shortfall when adding more. */
  defaultQuantity: number;
  onClose: () => void;
  onDone: (result: ShortageResult) => void;
}) {
  const u = plan.unit ?? "";
  const day = formatDue(plan.neededOn, true);
  const { shortage, demands } = plan;
  const onMarket = demands.filter((d) => d.post?.status === "OPEN").length;
  const [mode, setMode] = useState<Mode>("PUBLISH");
  const [quantity, setQuantity] = useState<number | null>(defaultQuantity);
  const [notes, setNotes] = useState(`Shortage from My stocks for ${day}.`);
  const [visibleTo, setVisibleTo] = useState<MarketRole[]>(["BUYER", "SELLER"]);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const publish = mode === "PUBLISH";

  async function submit() {
    if (!quantity || quantity <= 0) return setErrors(["Enter how much you need."]);
    if (publish && !visibleTo.length) return setErrors(["Choose who can see it on the market."]);
    setErrors([]);
    setBusy(true);
    const created = await apiRequest<Demand>("POST", "/api/demands", {
      productId,
      period: "DAILY",
      date: plan.neededOn,
      quantity,
      unit: plan.unit,
      fulfillment: "AT_ONCE",
      notes: notes.trim() || undefined,
    });
    if (!created.ok) {
      setBusy(false);
      return setErrors(created.errors);
    }
    const what = `${formatQty(quantity)} ${u} of ${plan.product} on ${day}`;
    if (!publish) {
      setBusy(false);
      return onDone({ severity: "success", summary: "Demand added", detail: `Demand added for ${what}. Find it under Supply & demand.` });
    }
    const posted = await apiRequest<FeedPost>("POST", "/api/feed", { demandId: created.data.id, visibleTo });
    setBusy(false);
    if (posted.ok) {
      onDone({
        severity: "success",
        summary: "Demand added and published",
        detail: `Demand added for ${what} and published to the market for ${audienceLabel(visibleTo)}.`,
      });
    } else {
      // The demand stays; it can be published later from Supply & demand.
      onDone({
        severity: "warn",
        summary: "Demand added, not published",
        detail: `Demand added for ${what}, but it couldn't be published: ${posted.errors.join(" ")} Publish it from Supply & demand.`,
      });
    }
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "36rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={`Short by ${formatQty(plan.shortfall)} ${u} of ${plan.product}`}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button
            type="button"
            label={publish ? "Add and publish" : "Add demand"}
            icon={publish ? "pi pi-megaphone" : "pi pi-plus-circle"}
            loading={busy}
            disabled={publish && !visibleTo.length}
            onClick={submit}
          />
        </div>
      }
    >
      <div className="flex flex-column gap-3">
        <FormErrors errors={errors} />
        <p className="m-0 line-height-3">
          Your usable stock covers {formatQty(plan.covered)} of the {formatQty(plan.requested)} {u} needed on {day}. Add a demand for
          the rest. It&apos;s saved under Supply &amp; demand as a daily demand for that day.
        </p>
        {(shortage.expected > 0 || shortage.askedFor > 0) && (
          <Message
            severity={shortage.uncovered > 0 ? "info" : "warn"}
            className="w-full justify-content-start"
            text={
              "Already handled: " +
              [
                shortage.askedFor > 0 &&
                  `${formatQty(shortage.askedFor)} ${u} on ${demands.length} open demand${demands.length === 1 ? "" : "s"}` +
                    (onMarket ? ` (${onMarket} on the market)` : ""),
                shortage.expected > 0 && `${formatQty(shortage.expected)} ${u} expected from supplies`,
              ]
                .filter(Boolean)
                .join(", ") +
              (shortage.uncovered > 0
                ? `. ${formatQty(shortage.uncovered)} ${u} is still uncovered.`
                : ". The whole shortage is covered; only add more if you expect those to fall through.")
            }
          />
        )}
        <SelectButton
          value={mode}
          options={MODES}
          optionLabel="label"
          allowEmpty={false}
          onChange={(e) => setMode(e.value as Mode)}
          itemTemplate={(o: (typeof MODES)[number]) => (
            <span className="flex align-items-center gap-2">
              <i className={o.icon} />
              {o.label}
            </span>
          )}
          aria-label="Add as demand, or add and publish to the market"
        />
        <div className="grid">
          <div className="col-12 sm:col-5 flex flex-column gap-2">
            <label htmlFor="shortage-qty">Quantity ({u})</label>
            <InputNumber inputId="shortage-qty" value={quantity} mode="decimal" maxFractionDigits={3} min={0} onValueChange={(e) => setQuantity(e.value ?? null)} />
            <small className="text-color-secondary">Short by {formatQty(plan.shortfall)} {u}</small>
          </div>
          <div className="col-12 sm:col-7 flex flex-column gap-2">
            <label htmlFor="shortage-day">Needed on</label>
            <span id="shortage-day" className="p-inputtext surface-100">
              {day}
            </span>
          </div>
          <div className="col-12 flex flex-column gap-2">
            <label htmlFor="shortage-notes">Notes (optional)</label>
            <InputTextarea id="shortage-notes" value={notes} rows={2} maxLength={500} autoResize onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
        {publish && (
          <>
            <AudiencePicker value={visibleTo} onChange={setVisibleTo} />
            {visibleTo.length > 0 && (
              <small className="text-color-secondary line-height-3">
                {visibleTo.includes("SELLER") || visibleTo.includes("SUPPLIER")
                  ? `All ${audienceLabel(visibleTo)} on AgriSync will see it and can offer to supply it.`
                  : "All buyers on AgriSync will see it, but nobody can offer to supply it."}
              </small>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
