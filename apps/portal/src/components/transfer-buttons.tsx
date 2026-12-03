"use client";

import { Button } from "primereact/button";

/** The Download / Upload pair on pages with bulk import and export (opens ExportDialog / CsvImportDialog). */
export function TransferButtons({ onDownload, onUpload, size }: { onDownload: () => void; onUpload: () => void; size?: "small" }) {
  return (
    <>
      <Button type="button" label="Download" icon="pi pi-download" outlined size={size} onClick={onDownload} />
      <Button type="button" label="Upload" icon="pi pi-upload" outlined size={size} onClick={onUpload} />
    </>
  );
}
