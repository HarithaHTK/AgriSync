"use client";

import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { type ReactNode, useState } from "react";
import { EXPORT_FORMATS, type ExportFormat } from "@/lib/export";
import { FormErrors } from "./form-errors";

/**
 * Reusable "Download" dialog: pick CSV / Excel / PDF (plus any page-specific options passed as
 * children), see how many rows will be included, then download. `onExport` builds the file.
 */
export function ExportDialog({
  title,
  rowCount,
  noun,
  onExport,
  onClose,
  children,
}: {
  title: string;
  rowCount: number;
  /** Plural noun for the summary, e.g. "products". */
  noun: string;
  onExport: (format: ExportFormat) => Promise<void> | void;
  onClose: () => void;
  /** Extra options (e.g. period, date range), shown above the format choice. */
  children?: ReactNode;
}) {
  const [format, setFormat] = useState<ExportFormat>("xlsx");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  async function run() {
    setBusy(true);
    setErrors([]);
    try {
      await onExport(format);
      onClose();
    } catch (e) {
      setErrors([`Couldn't create the file${e instanceof Error && e.message ? `: ${e.message}` : "."} Please try again.`]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "34rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={title}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button
            type="button"
            icon="pi pi-download"
            label={busy ? "Preparing…" : "Download"}
            loading={busy}
            disabled={rowCount === 0}
            onClick={run}
          />
        </div>
      }
    >
      <div className="flex flex-column gap-3">
        <FormErrors errors={errors} />
        {children}
        <fieldset className="border-none p-0 m-0 flex flex-column gap-2">
          <legend className="mb-2">Format</legend>
          {EXPORT_FORMATS.map((f) => (
            <label
              key={f.value}
              className={`app-export-option flex align-items-center gap-3 ${format === f.value ? "app-export-option-active" : ""}`}
            >
              <input
                type="radio"
                name="export-format"
                value={f.value}
                checked={format === f.value}
                onChange={() => setFormat(f.value)}
                className="app-export-radio"
              />
              <i className={`${f.icon} text-xl`} aria-hidden />
              <span className="flex flex-column">
                <span className="font-medium">{f.label}</span>
                <small className="text-color-secondary line-height-3">{f.hint}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <small className={rowCount ? "text-color-secondary" : "app-error-text"}>
          {rowCount ? `${rowCount.toLocaleString()} ${noun} will be included.` : `There are no ${noun} to download with these options.`}
        </small>
      </div>
    </Dialog>
  );
}
