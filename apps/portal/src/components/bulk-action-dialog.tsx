"use client";

import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { InputTextarea } from "primereact/inputtextarea";
import { Message } from "primereact/message";
import { type ReactNode, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { BulkResult } from "@/lib/types";
import { FormErrors } from "./form-errors";

const SHOWN = 8;

/**
 * Confirms one action on several selected rows, then posts `{ ids }` (plus `reason` when asked for) to `endpoint`.
 * The backend handles each row on its own: if some couldn't be done, they're listed here with the reason.
 */
export function BulkActionDialog({
  header,
  endpoint,
  items,
  confirmLabel,
  icon,
  severity,
  askReason,
  children,
  onClose,
  onDone,
}: {
  header: string;
  endpoint: string;
  /** The selected rows: id, and how to name them. */
  items: { id: string; label: string }[];
  confirmLabel: string;
  icon: string;
  severity: "danger" | "warning" | "success";
  /** Show an optional reason field (sent as `reason`). */
  askReason?: boolean;
  /** What will happen, above the list. */
  children: ReactNode;
  onClose: () => void;
  /** Called once something changed, with how many were done. */
  onDone: (done: number) => void;
}) {
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BulkResult | null>(null);

  async function confirm() {
    setBusy(true);
    setErrors([]);
    const r = await apiRequest<BulkResult>("POST", endpoint, { ids: items.map((i) => i.id), ...(askReason && reason.trim() ? { reason: reason.trim() } : {}) });
    setBusy(false);
    if (!r.ok) return setErrors(r.errors);
    if (!r.data.failed.length) return onDone(r.data.done.length);
    setResult(r.data);
  }

  if (result) {
    return (
      <Dialog
        visible
        modal
        draggable={false}
        style={{ width: "32rem" }}
        breakpoints={{ "640px": "95vw" }}
        header={result.done.length ? `${result.done.length} done, ${result.failed.length} skipped` : "Nothing was changed"}
        onHide={() => (result.done.length ? onDone(result.done.length) : onClose())}
        footer={<Button type="button" label="Close" onClick={() => (result.done.length ? onDone(result.done.length) : onClose())} autoFocus />}
      >
        <div className="flex flex-column gap-2">
          <Message severity="warn" text="These weren't changed:" className="w-full justify-content-start" />
          <ul className="m-0 pl-3 line-height-3">
            {result.failed.map((f) => (
              <li key={f.id}>
                <strong>{items.find((i) => i.id === f.id)?.label ?? f.name}</strong>: {f.reason}
              </li>
            ))}
          </ul>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "32rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={header}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} autoFocus />
          <Button type="button" label={busy ? "Working…" : confirmLabel} icon={icon} severity={severity} onClick={confirm} loading={busy} />
        </div>
      }
    >
      <div className="flex flex-column gap-3">
        <FormErrors errors={errors} />
        <div className="m-0 line-height-3">{children}</div>
        <ul className="m-0 pl-3 line-height-3">
          {items.slice(0, SHOWN).map((i) => (
            <li key={i.id}>{i.label}</li>
          ))}
          {items.length > SHOWN && <li className="text-color-secondary">and {items.length - SHOWN} more</li>}
        </ul>
        {askReason && (
          <div className="flex flex-column gap-2">
            <label htmlFor="bulk-reason">Reason (optional, only admins see it)</label>
            <InputTextarea id="bulk-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={500} autoResize />
          </div>
        )}
      </div>
    </Dialog>
  );
}

/** The bar above a table while rows are selected: the count, the actions, and Clear. */
export function SelectionBar({ count, onClear, children }: { count: number; onClear: () => void; children: ReactNode }) {
  if (!count) return null;
  return (
    <div className="flex flex-wrap align-items-center gap-2 px-4 py-2 surface-ground border-y-1 surface-border">
      <strong>{count} selected</strong>
      <span className="flex flex-wrap gap-2 ml-auto">
        {children}
        <Button type="button" label="Clear" icon="pi pi-times" size="small" text severity="secondary" onClick={onClear} />
      </span>
    </div>
  );
}
