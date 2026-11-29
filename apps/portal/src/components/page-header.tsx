import type { ReactNode } from "react";

/** Page title + muted subtitle, with optional actions on the right (dashboard design). */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap align-items-start justify-content-between gap-3 mb-5">
      <div>
        <h1 className="page-title m-0">{title}</h1>
        {subtitle && <p className="page-subtitle mt-2 mb-0">{subtitle}</p>}
      </div>
      {actions && <div className="flex align-items-center gap-2">{actions}</div>}
    </div>
  );
}
