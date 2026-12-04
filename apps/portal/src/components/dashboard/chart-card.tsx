"use client";

import Link from "next/link";
import { Button } from "primereact/button";
import { Message } from "primereact/message";
import type { ReactNode } from "react";
import { SectionCard } from "../section-card";

/** A dashboard chart: title, a one-line takeaway, the chart at a fixed height, or a message when there's nothing to draw. */
export function ChartCard({
  title,
  takeaway,
  empty,
  height = "16rem",
  children,
}: {
  title: string;
  takeaway?: ReactNode;
  /** When set, shown instead of the chart. */
  empty?: string | null;
  height?: string;
  children: ReactNode;
}) {
  return (
    <SectionCard title={title} className="h-full">
      {takeaway && <p className="mt-0 mb-3 text-color-secondary line-height-3">{takeaway}</p>}
      {empty ? (
        <Message severity="info" text={empty} className="w-full justify-content-start" />
      ) : (
        <div style={{ position: "relative", height }}>{children}</div>
      )}
    </SectionCard>
  );
}

/** A dashboard section: heading, a link to the full insight page, and its cards. */
export function DashboardSection({
  title,
  icon,
  subtitle,
  href,
  linkLabel = "View insights",
  error,
  children,
}: {
  title: string;
  icon: string;
  subtitle: string;
  href: string;
  linkLabel?: string;
  /** When set, the section shows this error instead of its cards. */
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-column gap-3 mb-4">
      <div className="flex align-items-end justify-content-between gap-2 flex-wrap">
        <div className="flex flex-column">
          <h2 className="m-0 text-xl font-semibold flex align-items-center gap-2">
            <i className={icon} />
            {title}
          </h2>
          <small className="text-color-secondary">{subtitle}</small>
        </div>
        <Link href={href}>
          <Button type="button" label={linkLabel} icon="pi pi-arrow-right" iconPos="right" text size="small" />
        </Link>
      </div>
      {error ? <Message severity="error" text={error} className="w-full justify-content-start" /> : children}
    </section>
  );
}

/** A small number tile for the top of a dashboard section. */
export function StatTile({ label, value, note, tone }: { label: string; value: string; note?: ReactNode; tone?: "success" | "danger" | "warning" }) {
  const color = tone === "success" ? "text-green-500" : tone === "danger" ? "text-red-500" : tone === "warning" ? "text-orange-500" : "";
  return (
    <div className="col-12 sm:col-6 xl:col">
      <div className="section-card h-full p-3">
        <div className="text-color-secondary">{label}</div>
        <div className={`text-2xl font-semibold mt-2 ${color}`}>{value}</div>
        {note && <small className="text-color-secondary line-height-3">{note}</small>}
      </div>
    </div>
  );
}
