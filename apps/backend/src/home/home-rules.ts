/** What counts as needing attention on Home. Pure (no Nest or Prisma), for the unit tests. */
import { WARNING_SEVERITIES, worse, type FloodSeverity } from "../floods/normalise.js";

/** A crop is "coming up" this many days before its harvest starts. */
export const HARVEST_SOON_DAYS = 14;
/** Rain in one day, in mm, that is worth a warning. */
export const HEAVY_RAIN_MM = 50;
/** Days ahead a warning looks, today included. Rain forecasts further out change too much to act on. */
const RAIN_DAYS = 3;
const FLOOD_DAYS = 7;

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

type Crop = { harvestFrom: string; harvestUntil: string | null };

/** Crops to harvest soon or already late, earliest first, from crops still in the field. */
export function harvestsComingUp<T extends Crop>(crops: T[], today: string): { plan: T; overdue: boolean }[] {
  const soon = addDays(today, HARVEST_SOON_DAYS);
  return crops
    .filter((c) => c.harvestFrom <= soon)
    .sort((a, b) => a.harvestFrom.localeCompare(b.harvestFrom))
    .map((plan) => ({ plan, overdue: (plan.harvestUntil ?? plan.harvestFrom) < today }));
}

export const HOME_ALERT_KINDS = ["FLOOD", "HEAVY_RAIN"] as const;
export interface HomeAlert {
  kind: (typeof HOME_ALERT_KINDS)[number];
  place: string;
  date: string;
  severity: FloodSeverity | null;
  river: string | null;
  rainMm: number | null;
}

type FloodPoint = { label: string; status: { severity: FloodSeverity; river: string | null } | null; days: { date: string; severity: FloodSeverity }[] };
type RainPoint = { label: string; days: { date: string; rainMm: number | null }[] };

const isWarning = (s: FloodSeverity) => WARNING_SEVERITIES.includes(s);

/** At most one flood and one rain warning per place: floods first, worst first, then rain, soonest first. */
export function weatherAlerts(floods: FloodPoint[], rain: RainPoint[], today: string): HomeAlert[] {
  const within = (days: number) => (d: { date: string }) => d.date >= today && d.date < addDays(today, days);

  const floodAlerts = floods.flatMap((p): HomeAlert[] => {
    if (!p.status) return [];
    const now = isWarning(p.status.severity);
    const days = p.days.filter(within(FLOOD_DAYS)).filter((d) => isWarning(d.severity));
    if (!now && !days.length) return [];
    return [
      {
        kind: "FLOOD",
        place: p.label,
        date: now ? today : days.map((d) => d.date).sort()[0],
        severity: days.reduce((s, d) => worse(s, d.severity), p.status.severity),
        river: p.status.river,
        rainMm: null,
      },
    ];
  });
  floodAlerts.sort(
    (a, b) => WARNING_SEVERITIES.indexOf(a.severity!) - WARNING_SEVERITIES.indexOf(b.severity!) || a.date.localeCompare(b.date),
  );

  const rainAlerts = rain.flatMap((p): HomeAlert[] => {
    const day = p.days
      .filter(within(RAIN_DAYS))
      .filter((d) => (d.rainMm ?? 0) >= HEAVY_RAIN_MM)
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    return day ? [{ kind: "HEAVY_RAIN", place: p.label, date: day.date, severity: null, river: null, rainMm: day.rainMm }] : [];
  });
  rainAlerts.sort((a, b) => a.date.localeCompare(b.date) || b.rainMm! - a.rainMm!);

  return [...floodAlerts, ...rainAlerts];
}

/** The value, or `fallback` when it fails or takes longer than `ms`. */
export async function within<T>(ms: number, value: Promise<T>, fallback: T): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<T>((resolve) => (timer = setTimeout(() => resolve(fallback), ms)));
  try {
    return await Promise.race([value.catch(() => fallback), late]);
  } finally {
    clearTimeout(timer);
  }
}
