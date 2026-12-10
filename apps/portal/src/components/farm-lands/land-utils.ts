import type { FarmLand, FarmLandStatus, LandRequestStatus } from "@/lib/types";
import { formatQty } from "../supply-demand/demand-utils";

type Severity = "success" | "info" | "warning" | "danger" | "secondary";

export const LAND_STATUS_LABELS: Record<FarmLandStatus, string> = { DRAFT: "Draft", OPEN: "On market", CLOSED: "Off market" };
export const LAND_STATUS_SEVERITY: Record<FarmLandStatus, Severity> = { DRAFT: "secondary", OPEN: "success", CLOSED: "secondary" };

export const LAND_REQUEST_LABELS: Record<LandRequestStatus, string> = {
  PENDING: "Awaiting answer",
  ACCEPTED: "Accepted",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
  CANCELLED: "Cancelled",
};
export const LAND_REQUEST_SEVERITY: Record<LandRequestStatus, Severity> = {
  PENDING: "warning",
  ACCEPTED: "success",
  REJECTED: "danger",
  WITHDRAWN: "secondary",
  CANCELLED: "secondary",
};

/** "2 acres", "30 perches", "1.5 hectares". */
export function formatArea(l: Pick<FarmLand, "area" | "areaUnit">): string {
  const plural = l.area === 1 ? "" : l.areaUnit === "perch" ? "es" : "s";
  return `${formatQty(l.area)} ${l.areaUnit}${plural}`;
}
