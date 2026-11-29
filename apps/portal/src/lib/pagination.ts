import type { DataTablePageEvent } from "primereact/datatable";
import { useState } from "react";

/** Rows (or day/week/month groups) per table page across the portal. */
export const PAGE_SIZE = 10;

/**
 * Controlled DataTable paging. The paginator only shows when there's more than one page. Goes back to the
 * first page when `resetKey` changes (pass the table's filters). Stays put when the rows refresh after an edit,
 * and moves to the last page if the current one no longer exists (e.g. after a delete).
 * Spread the result onto the DataTable.
 */
export function usePagination(total: number, resetKey = "") {
  const [state, setState] = useState({ first: 0, key: resetKey });
  const lastPage = Math.max(0, Math.floor((total - 1) / PAGE_SIZE) * PAGE_SIZE);
  const first = state.key === resetKey ? Math.min(state.first, lastPage) : 0;
  return {
    paginator: total > PAGE_SIZE,
    rows: PAGE_SIZE,
    first,
    onPage: (e: DataTablePageEvent) => setState({ first: e.first, key: resetKey }),
  };
}
