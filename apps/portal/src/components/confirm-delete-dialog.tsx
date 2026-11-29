"use client";

import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { type ReactNode, useState } from "react";
import { apiRequest } from "@/lib/api";
import { FormErrors } from "./form-errors";

/** Label/value pairs shown in a bordered summary so the user sees exactly what will be deleted. */
export interface DeleteSummaryItem {
  label: string;
  value: ReactNode;
}

/**
 * Reusable delete confirmation: warning icon, a message, an optional summary of the item, and a
 * "can't be undone" note. Cancel has focus by default so Enter doesn't delete. Sends DELETE to
 * `endpoint`, shows backend errors inline, and calls `onDeleted` on success.
 */
export function ConfirmDeleteDialog({
  header,
  confirmLabel = "Yes, delete",
  endpoint,
  summary,
  note = "This can't be undone.",
  onClose,
  onDeleted,
  children,
}: {
  header: string;
  confirmLabel?: string;
  endpoint: string;
  summary?: DeleteSummaryItem[];
  /** Shown under the summary; describe side effects here. */
  note?: ReactNode;
  onClose: () => void;
  onDeleted: () => void;
  children: ReactNode;
}) {
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function confirmDelete() {
    setBusy(true);
    setErrors([]);
    const result = await apiRequest("DELETE", endpoint);
    setBusy(false);
    if (result.ok) onDeleted();
    else setErrors(result.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "30rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={header}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button
            type="button"
            label="Cancel"
            severity="secondary"
            outlined
            onClick={onClose}
            disabled={busy}
            autoFocus
          />
          <Button
            type="button"
            label={busy ? "Deleting…" : confirmLabel}
            icon="pi pi-trash"
            severity="danger"
            onClick={confirmDelete}
            loading={busy}
          />
        </div>
      }
    >
      <div className="flex flex-column gap-3">
        <FormErrors errors={errors} />
        <div className="flex gap-3 align-items-start">
          <span className="app-delete-icon flex-shrink-0" aria-hidden>
            <i className="pi pi-exclamation-triangle" />
          </span>
          <div className="flex flex-column gap-3 flex-1 min-w-0">
            <div className="m-0 line-height-3">{children}</div>
            {summary && summary.length > 0 && (
              <dl className="app-delete-summary m-0">
                {summary.map((s) => (
                  <div key={s.label} className="flex justify-content-between gap-3">
                    <dt className="text-color-secondary">{s.label}</dt>
                    <dd className="m-0 font-medium text-right">{s.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {note && <small className="app-error-text line-height-3">{note}</small>}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
