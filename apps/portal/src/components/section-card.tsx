import type { ReactNode } from "react";

/**
 * Flat bordered card with a header row (title left, actions right) and a divider, as in the
 * dashboard design. `flush` drops the body padding, e.g. for a table that runs edge to edge.
 */
export function SectionCard({
  title,
  actions,
  flush = false,
  className = "",
  children,
}: {
  title: ReactNode;
  actions?: ReactNode;
  flush?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`section-card flex flex-column ${className}`}>
      <header className="section-card-header flex align-items-center justify-content-between gap-3">
        <h2 className="section-card-title m-0">{title}</h2>
        {actions && <div className="flex align-items-center gap-2">{actions}</div>}
      </header>
      <div className={flush ? "flex-1" : "section-card-body flex-1"}>{children}</div>
    </section>
  );
}
