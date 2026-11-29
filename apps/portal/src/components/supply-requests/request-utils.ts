import type { SupplyRequestStatus } from "@/lib/types";

export const REQUEST_STATUSES: SupplyRequestStatus[] = ["PENDING", "ACCEPTED", "REJECTED", "WITHDRAWN", "CANCELLED"];

export const REQUEST_STATUS_LABELS: Record<SupplyRequestStatus, string> = {
  PENDING: "Awaiting review",
  ACCEPTED: "Accepted",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
  CANCELLED: "Cancelled",
};

export const REQUEST_STATUS_SEVERITY: Record<SupplyRequestStatus, "warning" | "success" | "danger" | "secondary"> = {
  PENDING: "warning",
  ACCEPTED: "success",
  REJECTED: "danger",
  WITHDRAWN: "secondary",
  CANCELLED: "secondary",
};

export const REQUEST_STATUS_ICONS: Record<SupplyRequestStatus, string> = {
  PENDING: "pi pi-clock",
  ACCEPTED: "pi pi-check",
  REJECTED: "pi pi-times",
  WITHDRAWN: "pi pi-undo",
  CANCELLED: "pi pi-ban",
};

/** Request total in LKR, to 2 decimals. */
export const requestTotal = (r: { quantity: number; unitPrice: number }) => Math.round(r.quantity * r.unitPrice * 100) / 100;
