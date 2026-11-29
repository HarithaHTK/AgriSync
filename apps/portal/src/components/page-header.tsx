import type { ReactNode } from "react";
import { type BreadcrumbHome, type BreadcrumbItem, Breadcrumbs } from "./breadcrumbs";

/**
 * Page title + muted subtitle, with optional actions on the right (dashboard design).
 * Pass `breadcrumbs` to show a trail above the title (the last item is the current page).
 */
export function PageHeader({
  title,
  subtitle,
  actions,
  breadcrumbs,
  breadcrumbHome,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  breadcrumbHome?: BreadcrumbHome | null;
}) {
  return (
    <>
      {breadcrumbs && <Breadcrumbs items={breadcrumbs} home={breadcrumbHome} className="mb-3" />}
      <div className="flex flex-wrap align-items-start justify-content-between gap-3 mb-5">
        <div>
          <h1 className="page-title m-0">{title}</h1>
          {subtitle && <p className="page-subtitle mt-2 mb-0">{subtitle}</p>}
        </div>
        {actions && <div className="flex align-items-center gap-2">{actions}</div>}
      </div>
    </>
  );
}
