import type { ReactNode } from "react";

/** Label/value rows, e.g. account info or a service's health details. Dividers between rows only. */
export function DetailList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="m-0">
      {items.map((d, i) => (
        <div
          key={d.label}
          className={`flex justify-content-between gap-3 py-2 ${i > 0 ? "border-top-1 surface-border" : ""}`}
        >
          <dt className="text-color-secondary">{d.label}</dt>
          <dd className="m-0 text-right" style={{ wordBreak: "break-word" }}>
            {d.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
