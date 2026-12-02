"use client";

import { Button } from "primereact/button";
import { Checkbox } from "primereact/checkbox";
import { Dialog } from "primereact/dialog";
import { useState } from "react";
import { apiRequest } from "@/lib/api";
import { type FeedPost, MARKET_ROLES, type MarketRole } from "@/lib/types";

const OPTIONS: Record<MarketRole, { label: string; hint: string }> = {
  BUYER: { label: "Buyers", hint: "Other buyers can see what's in demand. They can't offer to supply it." },
  SELLER: { label: "Sellers", hint: "Sellers take on your demand and source it from smaller suppliers." },
  SUPPLIER: { label: "Suppliers", hint: "Large suppliers who can cover it can offer to supply you directly." },
};

const PLURAL: Record<MarketRole, string> = { BUYER: "buyers", SELLER: "sellers", SUPPLIER: "suppliers" };

/** "buyers, sellers + suppliers" (in a stable order). */
export function audienceLabel(list: readonly MarketRole[]): string {
  const names = MARKET_ROLES.filter((r) => list.includes(r)).map((r) => PLURAL[r]);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} + ${names[names.length - 1]}` : (names[0] ?? "nobody");
}

/** Tick any mix of buyers, sellers and suppliers to see a market post. */
export function AudiencePicker({ value, onChange }: { value: MarketRole[]; onChange: (next: MarketRole[]) => void }) {
  const toggle = (role: MarketRole, on: boolean) =>
    onChange(MARKET_ROLES.filter((r) => (r === role ? on : value.includes(r))));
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
            <strong>{OPTIONS[role].label}</strong>
            <small className="text-color-secondary line-height-3">{OPTIONS[role].hint}</small>
          </span>
        </label>
      ))}
      {!value.length && <small className="app-error-text">Tick at least one.</small>}
    </fieldset>
  );
}

/** Change who sees one of the buyer's open posts. */
export function AudienceDialog({
  post,
  onClose,
  onSaved,
}: {
  post: FeedPost;
  onClose: () => void;
  onSaved: (updated: FeedPost, dropped: MarketRole[]) => void;
}) {
  const [value, setValue] = useState<MarketRole[]>(post.visibleTo);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const dropped = (["SELLER", "SUPPLIER"] as const).filter((r) => post.visibleTo.includes(r) && !value.includes(r));

  async function save() {
    setBusy(true);
    setErrors([]);
    const result = await apiRequest<FeedPost>("PATCH", `/api/feed/${post.id}`, { visibleTo: value });
    setBusy(false);
    if (result.ok) onSaved(result.data, dropped);
    else setErrors(result.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "32rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={`Who sees ${post.product}?`}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="button" label="Save" icon="pi pi-check" onClick={save} loading={busy} disabled={!value.length} />
        </div>
      }
    >
      <div className="flex flex-column gap-3">
        {errors.map((m) => (
          <small key={m} className="app-error-text">
            {m}
          </small>
        ))}
        <AudiencePicker value={value} onChange={setValue} />
        {dropped.length > 0 && (
          <small className="text-color-secondary line-height-3">
            Pending requests from {audienceLabel(dropped)} on this post will be cancelled.
          </small>
        )}
      </div>
    </Dialog>
  );
}
