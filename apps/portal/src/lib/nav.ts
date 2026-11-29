/** Side-drawer menus, grouped into labeled sections. `icon` is a PrimeIcons class. */
export interface NavItem {
  label: string;
  href: string;
  icon: string;
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

export const ADMIN_NAV: NavSection[] = [
  { label: "Management", items: [{ label: "Users", href: "/admin", icon: "pi pi-users" }] },
  { label: "System", items: [{ label: "System health", href: "/admin/health", icon: "pi pi-heart" }] },
];

export const PORTAL_NAV: NavSection[] = [
  { label: "Main", items: [{ label: "Dashboard", href: "/dashboard", icon: "pi pi-home" }] },
  {
    label: "Records",
    items: [
      { label: "Products", href: "/dashboard/products", icon: "pi pi-box" },
      { label: "Consumption", href: "/dashboard/consumption", icon: "pi pi-shopping-cart" },
      { label: "Prices", href: "/dashboard/prices", icon: "pi pi-tag" },
      { label: "Supply & demand", href: "/dashboard/supply-demand", icon: "pi pi-arrow-right-arrow-left" },
    ],
  },
];

/** Logos in public/brand. FULL: sign-in, create account, expanded drawer. MARK: collapsed drawer. */
export const LOGO_FULL = "/brand/logo-full.png";
export const LOGO_MARK = "/brand/logo-mark.png";
