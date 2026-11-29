"use client";

import Link from "next/link";
import { BreadCrumb } from "primereact/breadcrumb";
import type { MenuItem, MenuItemOptions } from "primereact/menuitem";

export interface BreadcrumbItem {
  label: string;
  /** Omit for the current page (normally the last item). */
  href?: string;
  /** PrimeIcons class, e.g. "pi pi-home". */
  icon?: string;
}

export interface BreadcrumbHome {
  href: string;
  icon?: string;
  label?: string;
}

const DEFAULT_HOME: BreadcrumbHome = { href: "/dashboard", icon: "pi pi-home", label: "Home" };

/** One crumb: a client-side Next link, or plain text marked as the current page. */
function crumb(item: BreadcrumbItem, current: boolean, iconOnly = false): MenuItem {
  return {
    label: item.label,
    template: (_: MenuItem, options: MenuItemOptions) => {
      const content = (
        <>
          {item.icon && <i className={`${item.icon} app-breadcrumb-icon`} aria-hidden />}
          {iconOnly ? <span className="p-hidden-accessible">{item.label}</span> : <span>{item.label}</span>}
        </>
      );
      return current || !item.href ? (
        <span className={`${options.className} app-breadcrumb-current`} aria-current={current ? "page" : undefined}>
          {content}
        </span>
      ) : (
        <Link href={item.href} className={`${options.className} app-breadcrumb-link`}>
          {content}
        </Link>
      );
    },
  };
}

/**
 * Reusable breadcrumb trail (PrimeReact BreadCrumb + Next links). The last item is the current page.
 *
 * @example <Breadcrumbs items={[{ label: "Dashboard", href: "/dashboard" }, { label: "Consumption" }]} />
 */
export function Breadcrumbs({
  items,
  home = DEFAULT_HOME,
  className = "",
}: {
  items: BreadcrumbItem[];
  /** Leading icon crumb; pass null to hide it. Defaults to the portal dashboard. */
  home?: BreadcrumbHome | null;
  className?: string;
}) {
  const model = items.map((item, i) => crumb(item, i === items.length - 1));
  const homeItem = home
    ? crumb({ label: home.label ?? "Home", href: home.href, icon: home.icon ?? "pi pi-home" }, false, true)
    : undefined;

  return <BreadCrumb model={model} home={homeItem} className={`app-breadcrumb ${className}`} aria-label="Breadcrumb" />;
}
