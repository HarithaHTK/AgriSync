"use client";

import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { type ReactNode, useState } from "react";
import { apiRequest } from "@/lib/api";
import { FormErrors } from "./form-errors";

/**
 * Reusable "Delete …?" confirmation. Sends DELETE to `endpoint` and shows backend errors inline;
 * calls `onDeleted` on success so the caller can toast and refresh.
 */
export function ConfirmDeleteDialog({
  header,
  confirmLabel = "Delete",
  endpoint,
  onClose,
  onDeleted,
  children,
}: {
  header: string;
  confirmLabel?: string;
  endpoint: string;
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
      style={{ width: "28rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={header}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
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
        <div className="m-0 line-height-3">{children}</div>
      </div>
    </Dialog>
  );
}
