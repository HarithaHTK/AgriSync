import type { ProducePlan, ProducePlanStatus } from "@/lib/types";

export const PLAN_STATUS_LABELS: Record<ProducePlanStatus, string> = {
  PLANNED: "Planned",
  PLANTED: "Planted",
  GROWING: "Growing",
  HARVESTED: "Harvested",
  FAILED: "Failed",
};

export const PLAN_STATUS_ICONS: Record<ProducePlanStatus, string> = {
  PLANNED: "pi pi-calendar",
  PLANTED: "pi pi-map-marker",
  GROWING: "pi pi-sun",
  HARVESTED: "pi pi-check-circle",
  FAILED: "pi pi-times-circle",
};

export const PLAN_STATUS_SEVERITY: Record<ProducePlanStatus, "info" | "warning" | "success" | "danger" | "secondary"> = {
  PLANNED: "secondary",
  PLANTED: "info",
  GROWING: "warning",
  HARVESTED: "success",
  FAILED: "danger",
};

/** Crops still in the field: they show under My stocks → Incoming until harvested. */
export const GROWING: ProducePlanStatus[] = ["PLANNED", "PLANTED", "GROWING"];
export const isGrowing = (p: ProducePlan) => GROWING.includes(p.status);

export type PlanFilter = "ACTIVE" | "HARVESTED" | "FAILED" | "ALL";
export const PLAN_FILTERS: { label: string; value: PlanFilter }[] = [
  { label: "In the field", value: "ACTIVE" },
  { label: "Harvested", value: "HARVESTED" },
  { label: "Failed", value: "FAILED" },
  { label: "All", value: "ALL" },
];
export const matchesFilter = (p: ProducePlan, f: PlanFilter) =>
  f === "ALL" || (f === "ACTIVE" ? isGrowing(p) : p.status === f);

/** The offers on the market from a plan (not drafts or closed ones). */
export const openOffers = (p: ProducePlan) => p.offers.filter((o) => o.status === "OPEN");

/** My produce tabs: the supplier's crops and their land. */
export const MY_PRODUCE_TABS = ["crops", "land"] as const;
export type MyProduceTab = (typeof MY_PRODUCE_TABS)[number];

/** The `?tab=` value as a My produce tab, or Crops. */
export const myProduceTabOf = (raw: string | string[] | undefined): MyProduceTab =>
  (MY_PRODUCE_TABS as readonly string[]).includes(raw as string) ? (raw as MyProduceTab) : "crops";
