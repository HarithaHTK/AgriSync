import type { OrderPieceStatus, SellerOrder, SellerOrderStatus } from "@/lib/types";

export const ORDER_STATUSES: SellerOrderStatus[] = ["IN_PROGRESS", "READY", "DELIVERED", "CANCELLED"];

export const ORDER_STATUS_LABELS: Record<SellerOrderStatus, string> = {
  IN_PROGRESS: "In progress",
  READY: "Ready",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export const ORDER_STATUS_SEVERITY: Record<SellerOrderStatus, "info" | "warning" | "success" | "secondary"> = {
  IN_PROGRESS: "info",
  READY: "warning",
  DELIVERED: "success",
  CANCELLED: "secondary",
};

export const ORDER_STATUS_ICONS: Record<SellerOrderStatus, string> = {
  IN_PROGRESS: "pi pi-spinner",
  READY: "pi pi-box",
  DELIVERED: "pi pi-check",
  CANCELLED: "pi pi-ban",
};

export const PIECE_STATUS_LABELS: Record<OrderPieceStatus, string> = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  RECEIVED: "Received",
  CANCELLED: "Cancelled",
};

export const PIECE_STATUS_SEVERITY: Record<OrderPieceStatus, "secondary" | "info" | "success" | "danger"> = {
  PENDING: "secondary",
  CONFIRMED: "info",
  RECEIVED: "success",
  CANCELLED: "danger",
};

/** Pieces can change while the order is open and the buyer still expects it (mirrors the backend). */
export const isOrderEditable = (o: SellerOrder) =>
  (o.status === "IN_PROGRESS" || o.status === "READY") && o.buyerSupplyStatus !== null && o.buyerSupplyStatus !== "CANCELLED";

/** Why the order is locked by the buyer, if it is. */
export function buyerProblem(o: SellerOrder): string | null {
  if (o.status === "DELIVERED" || o.status === "CANCELLED") return null;
  if (o.buyerSupplyStatus === null) return "The buyer removed this supply from their records. Contact them before sourcing more, then cancel the order.";
  if (o.buyerSupplyStatus === "CANCELLED") return "The buyer cancelled this supply. Contact them before sourcing more, then cancel the order.";
  return null;
}
