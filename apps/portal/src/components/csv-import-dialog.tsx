"use client";

import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dialog } from "primereact/dialog";
import { Message } from "primereact/message";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { type ChangeEvent, type ReactNode, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { ImportPreview, ImportResult, ImportRow } from "@/lib/types";
import { FormErrors } from "./form-errors";

const MAX_BYTES = 1_048_576;

/** Quotes a CSV cell when needed (commas, quotes, newlines). */
const cell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const toCsv = (rows: string[][]) => rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";

function download(filename: string, text: string) {
  // BOM so Excel opens UTF-8 (e.g. "–", "×") correctly.
  const url = URL.createObjectURL(new Blob(["﻿", text], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Reusable CSV bulk upload: download a template → choose a file → the server validates every row →
 * review accepted rows (with notes) and rejected rows (with reasons) → upload the accepted rows or
 * choose another file. The server re-validates on upload, so only rows that are still valid are saved.
 */
export function CsvImportDialog({
  title,
  templateName,
  templateRows,
  help,
  previewEndpoint,
  importEndpoint,
  noun,
  onClose,
  onImported,
}: {
  title: string;
  /** Download file name, e.g. "products-template.csv". */
  templateName: string;
  /** Header row first, then example rows. */
  templateRows: string[][];
  /** Rules shown before choosing a file. */
  help: ReactNode;
  previewEndpoint: string;
  importEndpoint: string;
  /** Plural noun for buttons, e.g. "products" / "records". */
  noun: string;
  onClose: () => void;
  onImported: (result: ImportResult) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState<"checking" | "uploading" | null>(null);
  const [tab, setTab] = useState(0);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = ""; // allow choosing the same file again after fixing it
    if (!f) return;
    setErrors([]);
    setPreview(null);
    if (f.size > MAX_BYTES) return setErrors(["The file is too large (max 1 MB). Split it into smaller files."]);
    if (!/\.csv$/i.test(f.name) && f.type !== "text/csv") return setErrors(["Choose a .csv file (save your sheet as CSV first)."]);

    const text = await f.text();
    setFile({ name: f.name, text });
    setBusy("checking");
    const result = await apiRequest<ImportPreview>("POST", previewEndpoint, { csv: text });
    setBusy(null);
    if (!result.ok) return setErrors(result.errors);
    setPreview(result.data);
    setTab(result.data.acceptedCount === 0 && result.data.rejectedCount > 0 ? 1 : 0);
  }

  async function upload() {
    if (!file) return;
    setBusy("uploading");
    setErrors([]);
    const result = await apiRequest<ImportResult>("POST", importEndpoint, { csv: file.text });
    setBusy(null);
    if (result.ok) onImported(result.data);
    else setErrors(result.errors);
  }

  function downloadRejected() {
    if (!preview) return;
    const rejected = preview.rows.filter((r) => r.status === "REJECTED");
    download(
      file?.name.replace(/\.csv$/i, "") + "-rejected.csv",
      toCsv([
        [...preview.columns, "error"],
        ...rejected.map((r) => [...preview.columns.map((c) => r.values[c] ?? ""), r.messages.join(" ")]),
      ]),
    );
  }

  const chooseFile = () => fileInput.current?.click();
  const accepted = preview?.rows.filter((r) => r.status === "ACCEPTED") ?? [];
  const rejected = preview?.rows.filter((r) => r.status === "REJECTED") ?? [];

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: preview ? "68rem" : "40rem" }}
      breakpoints={{ "1100px": "95vw" }}
      header={title}
      onHide={() => !busy && onClose()}
      footer={
        preview ? (
          <div className="flex flex-wrap justify-content-between gap-2">
            <Button
              type="button"
              label="Choose another file"
              icon="pi pi-refresh"
              severity="secondary"
              outlined
              onClick={chooseFile}
              disabled={!!busy}
            />
            <div className="flex gap-2">
              <Button type="button" label="Cancel" severity="secondary" text onClick={onClose} disabled={!!busy} />
              <Button
                type="button"
                icon="pi pi-upload"
                label={
                  busy === "uploading"
                    ? "Uploading…"
                    : `Upload ${preview.acceptedCount} accepted ${preview.acceptedCount === 1 ? noun.replace(/s$/, "") : noun}`
                }
                loading={busy === "uploading"}
                disabled={!preview.acceptedCount || !!busy}
                onClick={upload}
              />
            </div>
          </div>
        ) : (
          <div className="flex justify-content-end">
            <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={!!busy} />
          </div>
        )
      }
    >
      <input ref={fileInput} type="file" accept=".csv,text/csv" className="hidden" onChange={onFile} aria-hidden tabIndex={-1} />
      <div className="flex flex-column gap-3">
        <FormErrors errors={errors} />

        {!preview && (
          <>
            <div className="app-import-step flex flex-column gap-2">
              <strong>1. Download the template</strong>
              <span className="text-color-secondary line-height-3">
                Fill it in with Excel, Google Sheets or any spreadsheet app, then save it as CSV.
              </span>
              <div>
                <Button
                  type="button"
                  label="Download template"
                  icon="pi pi-download"
                  outlined
                  size="small"
                  onClick={() => download(templateName, toCsv(templateRows))}
                />
              </div>
              <div className="text-sm line-height-3 app-import-help">{help}</div>
            </div>
            <div className="app-import-step flex flex-column gap-2">
              <strong>2. Upload your file</strong>
              <span className="text-color-secondary line-height-3">
                Every row is checked first. You&apos;ll see which rows will be added and why any are rejected before
                anything is saved.
              </span>
              <div>
                <Button
                  type="button"
                  label={busy === "checking" ? "Checking…" : "Choose CSV file"}
                  icon="pi pi-file-import"
                  loading={busy === "checking"}
                  onClick={chooseFile}
                />
              </div>
            </div>
          </>
        )}

        {preview && (
          <>
            <div className="flex flex-wrap align-items-center gap-2">
              <i className="pi pi-file text-color-secondary" aria-hidden />
              <span className="font-medium">{file?.name}</span>
              <Tag value={`${preview.acceptedCount} accepted`} severity="success" icon="pi pi-check" />
              <Tag value={`${preview.rejectedCount} rejected`} severity={preview.rejectedCount ? "danger" : "secondary"} icon="pi pi-times" />
            </div>
            {preview.warnings.map((w) => (
              <Message key={w} severity="warn" text={w} className="w-full justify-content-start" />
            ))}
            <Message
              severity={preview.rejectedCount ? "info" : "success"}
              className="w-full justify-content-start"
              text={
                preview.acceptedCount === 0
                  ? "No rows can be added. Fix the rejected rows (download them with their reasons) and choose the file again."
                  : preview.rejectedCount
                    ? `Upload the ${preview.acceptedCount} accepted rows now (rejected rows are skipped), or fix the rejected rows and choose the file again.`
                    : "All rows passed. Review the notes and upload."
              }
            />
            <TabView activeIndex={tab} onTabChange={(e) => setTab(e.index)} className="app-tabs app-import-tabs">
              <TabPanel header={`Accepted (${accepted.length})`}>
                <PreviewTable rows={accepted} columns={preview.columns} kind="notes" />
              </TabPanel>
              <TabPanel header={`Rejected (${rejected.length})`}>
                {rejected.length > 0 && (
                  <div className="flex justify-content-end py-2">
                    <Button
                      type="button"
                      size="small"
                      text
                      icon="pi pi-download"
                      label="Download rejected rows with reasons"
                      onClick={downloadRejected}
                    />
                  </div>
                )}
                <PreviewTable rows={rejected} columns={preview.columns} kind="reasons" />
              </TabPanel>
            </TabView>
          </>
        )}
      </div>
    </Dialog>
  );
}

function PreviewTable({ rows, columns, kind }: { rows: ImportRow[]; columns: string[]; kind: "notes" | "reasons" }) {
  return (
    <DataTable
      value={rows}
      dataKey="line"
      size="small"
      className="app-table"
      scrollable
      scrollHeight="22rem"
      emptyMessage={kind === "notes" ? "No rows were accepted." : "No rows were rejected."}
    >
      <Column header="Row" field="line" style={{ width: "4rem" }} />
      {columns.map((c) => (
        <Column
          key={c}
          header={c}
          body={(r: ImportRow) =>
            r.values[c] ? <span className="white-space-nowrap">{r.values[c]}</span> : <span className="text-color-secondary">—</span>
          }
        />
      ))}
      <Column
        header={kind === "notes" ? "Notes" : "Why it was rejected"}
        style={{ minWidth: "18rem" }}
        body={(r: ImportRow) =>
          r.messages.length ? (
            <ul className={`m-0 pl-3 line-height-3 ${kind === "reasons" ? "app-error-text" : "text-color-secondary"}`}>
              {r.messages.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          ) : (
            <span className="text-color-secondary">—</span>
          )
        }
      />
    </DataTable>
  );
}
