"use client";

import { Button } from "primereact/button";
import { Checkbox } from "primereact/checkbox";
import { Dialog } from "primereact/dialog";
import { type ReactNode, useState } from "react";
import { MARKET_ROLES, type MarketRole } from "@/lib/types";

export type AudienceHints = Record<MarketRole, string>;

/** What each audience does with a buyer's demand post. */
export const DEMAND_HINTS: AudienceHints = {
  BUYER: "Other buyers with extra stock can offer to supply it.",
  SELLER: "Sellers take on your demand and source it from smaller suppliers.",
  SUPPLIER: "Large suppliers who can cover it can offer to supply you directly.",
};

/** What each audience does with the unassigned part of a seller's or supplier's order. */
export const ORDER_HINTS: AudienceHints = {
  BUYER: "Buyers with extra stock can offer part of it.",
  SELLER: "Sellers can offer stock they have.",
  SUPPLIER: "Suppliers can offer to supply part of it.",
};

/** What each audience does with a seller's or supplier's produce. */
export const PRODUCE_HINTS: AudienceHints = {
  BUYER: "Buyers can request it for their demands.",
  SELLER: "Sellers can buy it for their orders or their own stock.",
  SUPPLIER: "Other suppliers can buy it to cover their orders or for stock.",
};

const LABEL: Record<MarketRole, string> = { BUYER: "Buyers", SELLER: "Sellers", SUPPLIER: "Suppliers" };
const PLURAL: Record<MarketRole, string> = { BUYER: "buyers", SELLER: "sellers", SUPPLIER: "suppliers" };

/** "buyers, sellers + suppliers" (in a stable order). */
export function audienceLabel(list: readonly MarketRole[]): string {
  const names = MARKET_ROLES.filter((r) => list.includes(r)).map((r) => PLURAL[r]);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} + ${names[names.length - 1]}` : (names[0] ?? "nobody");
}

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Tick any mix of buyers, sellers and suppliers to see something on the market. */
export function AudiencePicker({
  value,
  onChange,
  hints = DEMAND_HINTS,
}: {
  value: MarketRole[];
  onChange: (next: MarketRole[]) => void;
  hints?: AudienceHints;
}) {
  const toggle = (role: MarketRole, on: boolean) => onChange(MARKET_ROLES.filter((r) => (r === role ? on : value.includes(r))));
  return (
    <fieldset className="border-none p-0 m-0 flex flex-column gap-2">
      <legend className="mb-2 font-medium">Who can see it</legend>
      {MARKET_ROLES.map((role) => (
        <label
          key={role}
          htmlFor={`audience-${role}`}
          className={`flex align-items-start gap-2 p-3 border-1 border-round surface-border cursor-pointer ${value.includes(role) ? "border-primary" : ""}`}
        >
          <Checkbox inputId={`audience-${role}`} checked={value.includes(role)} onChange={(e) => toggle(role, !!e.checked)} />
          <span className="flex flex-column gap-1">
            <strong>{LABEL[role]}</strong>
            <small className="text-color-secondary line-height-3">{hints[role]}</small>
          </span>
        </label>
      ))}
      {!value.length && <small className="app-error-text">Tick at least one.</small>}
    </fieldset>
  );
}

/**
 * Change who sees something already on the market. `onSave` sends the new list; unticking sellers or suppliers
 * (whose pending requests the backend then cancels) is called out before saving.
 */
export function AudienceDialog({
  title,
  initial,
  hints,
  droppable = ["BUYER", "SELLER", "SUPPLIER"],
  saveLabel = "Save",
  children,
  onSave,
  onClose,
  onSaved,
}: {
  title: string;
  initial: MarketRole[];
  hints?: AudienceHints;
  saveLabel?: string;
  /** Extra content under the checkboxes, e.g. what people will see. */
  children?: ReactNode;
  /** Roles whose pending requests are cancelled when unticked. */
  droppable?: MarketRole[];
  onSave: (visibleTo: MarketRole[]) => Promise<{ ok: true } | { ok: false; errors: string[] }>;
  onClose: () => void;
  onSaved: (visibleTo: MarketRole[], dropped: MarketRole[]) => void;
}) {
  const [value, setValue] = useState<MarketRole[]>(initial);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const dropped = droppable.filter((r) => initial.includes(r) && !value.includes(r));

  async function save() {
    setBusy(true);
    setErrors([]);
    const result = await onSave(value);
    setBusy(false);
    if (result.ok) onSaved(value, dropped);
    else setErrors(result.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "32rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={title}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="button" label={saveLabel} icon="pi pi-check" onClick={save} loading={busy} disabled={!value.length} />
        </div>
      }
    >
      <div className="flex flex-column gap-3">
        {errors.map((m) => (
          <small key={m} className="app-error-text">
            {m}
          </small>
        ))}
        <AudiencePicker value={value} onChange={setValue} hints={hints} />
        {children}
        {dropped.length > 0 && (
          <small className="text-color-secondary line-height-3">
            Pending requests from {audienceLabel(dropped)} will be cancelled.
          </small>
        )}
      </div>
    </Dialog>
  );
}
