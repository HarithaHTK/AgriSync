"use client";

import { Calendar } from "primereact/calendar";
import { SelectButton } from "primereact/selectbutton";
import { useMemo, useState } from "react";
import { type ExportColumn, exportData, fileDate, generatedAt } from "@/lib/export";
import { CONSUMPTION_PERIODS, type ConsumptionPeriod, PERIOD_LABELS } from "@/lib/types";
import { ExportDialog } from "../export-dialog";
import { formatPeriod, toIsoDate } from "./period-dates";
import type { LineStatus, PeriodGroup, ProductLine } from "./reconcile";

const PERIOD_OPTIONS = CONSUMPTION_PERIODS.map((p) => ({ label: PERIOD_LABELS[p], value: p }));
const STATUS_LABEL: Record<LineStatus, string> = {
  entered: "Entered",
  calculated: "Calculated",
  confirmed: "Confirmed",
  adjusted: "Adjusted",
};

/** One exported row: a product within a period, with the system's figure where it differs. */
interface ExportRow {
  group: PeriodGroup;
  line: ProductLine;
}

/**
 * Download consumption as CSV / Excel / PDF for one period type (default: the open tab), optionally
 * limited to a date range. Rows match what the tables show: your figure where entered, else the system's.
 */
export function ConsumptionExportDialog({
  groups,
  defaultPeriod,
  onClose,
}: {
  groups: Record<ConsumptionPeriod, PeriodGroup[]>;
  defaultPeriod: ConsumptionPeriod;
  onClose: () => void;
}) {
  const [period, setPeriod] = useState<ConsumptionPeriod>(defaultPeriod);
  const [range, setRange] = useState<(Date | null)[] | null>(null);
  const from = range?.[0] ? toIsoDate(range[0]) : null;
  const to = range?.[1] ? toIsoDate(range[1]) : from; // a single picked day means just that day

  const rows = useMemo<ExportRow[]>(
    () =>
      groups[period]
        // A period is included when it overlaps the chosen range.
        .filter((g) => (!from || g.periodEnd >= from) && (!to || g.periodStart <= to))
        .sort((a, b) => a.periodStart.localeCompare(b.periodStart))
        .flatMap((group) => group.lines.map((line) => ({ group, line }))),
    [groups, period, from, to],
  );

  async function onExport(format: Parameters<typeof exportData>[0]) {
    const daily = period === "DAILY";
    const system = (r: ExportRow) => (r.line.status === "adjusted" ? r.line.calculated : null);
    const columns: ExportColumn<ExportRow>[] = [
      { header: "Period", csvHeader: "period", value: (r) => formatPeriod(r.group), width: 18 },
      { header: "Start", csvHeader: "period_start", value: (r) => r.group.periodStart, width: 12 },
      ...(daily ? [] : [{ header: "End", csvHeader: "period_end", value: (r: ExportRow) => r.group.periodEnd, width: 12 }]),
      { header: "Product", csvHeader: "product", value: (r) => r.line.product, width: 28 },
      { header: "Category", csvHeader: "category", value: (r) => r.line.category ?? "Uncategorized", width: 18 },
      { header: "Quantity", csvHeader: "quantity", value: (r) => r.line.effective.quantity, type: "number", width: 11 },
      { header: "Unit", csvHeader: "unit", value: (r) => r.line.effective.unit, width: 8 },
      { header: "Spent (Rs.)", csvHeader: "amount_spent", value: (r) => r.line.effective.amountSpent, type: "money", width: 15 },
      ...(daily
        ? []
        : ([
            { header: "Source", csvHeader: "source", value: (r) => STATUS_LABEL[r.line.status], width: 12 },
            { header: "System quantity", csvHeader: "system_quantity", value: (r) => system(r)?.quantity ?? null, type: "number", width: 15 },
            { header: "System spent (Rs.)", csvHeader: "system_amount_spent", value: (r) => system(r)?.amountSpent ?? null, type: "money", width: 18 },
          ] satisfies ExportColumn<ExportRow>[])),
    ];
    const rangeText = from ? `${from === to ? from : `${from} to ${to}`}` : "All dates";
    await exportData(format, {
      filename: `agrisync-consumption-${period.toLowerCase()}-${fileDate()}`,
      title: `${PERIOD_LABELS[period]} consumption`,
      subtitle: [
        `${rangeText} · ${rows.length} rows${daily ? "" : " · Your figures where entered, otherwise system-calculated"}`,
        generatedAt(),
      ],
      sheetName: `${PERIOD_LABELS[period]} consumption`,
      columns,
      rows,
      totals: ["amount_spent"],
    });
  }

  return (
    <ExportDialog title="Download consumption" rowCount={rows.length} noun="rows" onExport={onExport} onClose={onClose}>
      <div className="flex flex-column gap-2">
        <span id="export-period-label">Period</span>
        <SelectButton
          aria-labelledby="export-period-label"
          value={period}
          options={PERIOD_OPTIONS}
          allowEmpty={false}
          onChange={(e) => e.value && setPeriod(e.value as ConsumptionPeriod)}
        />
      </div>
      <div className="flex flex-column gap-2">
        <label htmlFor="export-range">
          Date range <span className="text-color-secondary">(optional)</span>
        </label>
        <Calendar
          inputId="export-range"
          value={range as Date[] | null}
          onChange={(e) => setRange((e.value as (Date | null)[] | null) ?? null)}
          selectionMode="range"
          readOnlyInput
          showIcon
          showButtonBar
          dateFormat="dd M yy"
          placeholder="All dates"
          maxDate={new Date()}
        />
        <small className="text-color-secondary">
          Weeks and months that overlap the range are included in full.
        </small>
      </div>
    </ExportDialog>
  );
}
