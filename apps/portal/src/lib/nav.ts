/** Side-drawer menus. `icon` is a PrimeIcons class; add entries here as pages are built. */
export interface NavItem {
  label: string;
  href: string;
  icon: string;
}

export const ADMIN_NAV: NavItem[] = [
  { label: "Users", href: "/admin", icon: "pi pi-users" },
  { label: "System health", href: "/admin/health", icon: "pi pi-heart" },
];

export const PORTAL_NAV: NavItem[] = [{ label: "Dashboard", href: "/dashboard", icon: "pi pi-home" }];

/** Logos in public/brand. FULL: sign-in, create account, expanded drawer. MARK: collapsed drawer. */
export const LOGO_FULL = "/brand/logo-full.png";
export const LOGO_MARK = "/brand/logo-mark.png";
