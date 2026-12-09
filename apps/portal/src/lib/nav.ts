import type { Role } from "./types";

/** Side-drawer menus, grouped into labeled sections. `icon` is a PrimeIcons class. */
export interface NavItem {
  label: string;
  href: string;
  icon: string;
}

export interface NavSection {
  label: string;
  items: NavItem[];
  /** Shown only in the top bar's quick links (as a menu), not in the side menu. */
  topBarOnly?: boolean;
}

/** The AI chat page (saved chats with the assistant), listed before Marketplace in every portal. */
const chatSection = (href: string): NavSection => ({ label: "Assistant", items: [{ label: "AI chat", href, icon: "pi pi-comments" }] });

export const ADMIN_NAV: NavSection[] = [
  { label: "Main", items: [{ label: "Dashboard", href: "/admin", icon: "pi pi-home" }] },
  chatSection("/admin/chat"),
  {
    label: "Management",
    items: [
      { label: "Users", href: "/admin/users", icon: "pi pi-users" },
      { label: "Manage AI", href: "/admin/ai", icon: "pi pi-sparkles" },
    ],
  },
  { label: "System", items: [{ label: "System health", href: "/admin/health", icon: "pi pi-heart" }] },
];

/** Buyer dashboard (/dashboard). */
export const PORTAL_NAV: NavSection[] = [
  { label: "Main", items: [{ label: "Dashboard", href: "/dashboard", icon: "pi pi-home" }] },
  chatSection("/dashboard/chat"),
  { label: "Marketplace", items: [{ label: "Market", href: "/dashboard/market", icon: "pi pi-shop" }] },
  {
    label: "Insights",
    topBarOnly: true,
    items: [
      { label: "Business", href: "/dashboard/insights/business", icon: "pi pi-chart-line" },
      { label: "Stocks", href: "/dashboard/insights/stocks", icon: "pi pi-chart-bar" },
      { label: "Market", href: "/dashboard/insights/market", icon: "pi pi-globe" },
      { label: "Weather", href: "/dashboard/insights/weather", icon: "pi pi-cloud" },
    ],
  },
  {
    label: "Selling",
    items: [
      { label: "My stocks", href: "/dashboard/produce", icon: "pi pi-tags" },
      { label: "Orders", href: "/dashboard/orders", icon: "pi pi-box" },
      { label: "My requests", href: "/dashboard/requests", icon: "pi pi-send" },
    ],
  },
  {
    label: "Records",
    items: [
      { label: "Supply & demand", href: "/dashboard/supply-demand", icon: "pi pi-arrow-right-arrow-left" },
      { label: "Consumption", href: "/dashboard/consumption", icon: "pi pi-shopping-cart" },
      { label: "Traders", href: "/dashboard/traders", icon: "pi pi-users" },
      { label: "Prices", href: "/dashboard/prices", icon: "pi pi-tag" },
      { label: "Products", href: "/dashboard/products", icon: "pi pi-box" },
    ],
  },
];

/** Seller portal (/seller). */
export const SELLER_NAV: NavSection[] = [
  { label: "Main", items: [{ label: "Dashboard", href: "/seller", icon: "pi pi-home" }] },
  chatSection("/seller/chat"),
  {
    label: "Marketplace",
    items: [{ label: "Market", href: "/seller/feed", icon: "pi pi-shop" }],
  },
  {
    label: "Insights",
    topBarOnly: true,
    items: [
      { label: "Business", href: "/seller/insights/business", icon: "pi pi-chart-line" },
      { label: "Stocks", href: "/seller/insights/stocks", icon: "pi pi-chart-bar" },
      { label: "Market", href: "/seller/insights/market", icon: "pi pi-globe" },
      { label: "Weather", href: "/seller/insights/weather", icon: "pi pi-cloud" },
    ],
  },
  {
    label: "Selling",
    items: [
      { label: "My stocks", href: "/seller/produce", icon: "pi pi-tags" },
      { label: "Orders", href: "/seller/orders", icon: "pi pi-box" },
      { label: "My requests", href: "/seller/requests", icon: "pi pi-send" },
    ],
  },
  {
    label: "Records",
    items: [
      { label: "Supply & demand", href: "/seller/supply-demand", icon: "pi pi-arrow-right-arrow-left" },
      { label: "Traders", href: "/seller/traders", icon: "pi pi-users" },
      { label: "Prices", href: "/seller/prices", icon: "pi pi-tag" },
      { label: "Products", href: "/seller/products", icon: "pi pi-box" },
    ],
  },
];

/** Supplier portal (/supplier): producers and growers. Same sections as the seller portal. */
export const SUPPLIER_NAV: NavSection[] = [
  { label: "Main", items: [{ label: "Dashboard", href: "/supplier", icon: "pi pi-home" }] },
  chatSection("/supplier/chat"),
  {
    label: "Marketplace",
    items: [{ label: "Market", href: "/supplier/feed", icon: "pi pi-shop" }],
  },
  {
    label: "Insights",
    topBarOnly: true,
    items: [
      { label: "Business", href: "/supplier/insights/business", icon: "pi pi-chart-line" },
      { label: "Stocks", href: "/supplier/insights/stocks", icon: "pi pi-chart-bar" },
      { label: "Produce", href: "/supplier/insights/produce", icon: "pi pi-sun" },
      { label: "Market", href: "/supplier/insights/market", icon: "pi pi-globe" },
      { label: "Weather", href: "/supplier/insights/weather", icon: "pi pi-cloud" },
    ],
  },
  {
    label: "Selling",
    items: [
      { label: "My produce", href: "/supplier/my-produce", icon: "pi pi-sun" },
      { label: "My stocks", href: "/supplier/produce", icon: "pi pi-tags" },
      { label: "Orders", href: "/supplier/orders", icon: "pi pi-box" },
      { label: "My requests", href: "/supplier/requests", icon: "pi pi-send" },
    ],
  },
  {
    label: "Records",
    items: [
      { label: "Supply & demand", href: "/supplier/supply-demand", icon: "pi pi-arrow-right-arrow-left" },
      { label: "Traders", href: "/supplier/traders", icon: "pi pi-users" },
      { label: "Prices", href: "/supplier/prices", icon: "pi pi-tag" },
      { label: "Products", href: "/supplier/products", icon: "pi pi-box" },
    ],
  },
];

/** Logos in public/brand. FULL: sign-in, create account, expanded drawer. MARK: collapsed drawer. */
export const LOGO_FULL = "/brand/logo-full.png";
export const LOGO_MARK = "/brand/logo-mark.png";

/** Each portal's own profile page, opened from the avatar menu. */
export const PROFILE_HREF: Record<Role, string> = {
  ADMIN: "/admin/profile",
  BUYER: "/dashboard/profile",
  SELLER: "/seller/profile",
  SUPPLIER: "/supplier/profile",
};

/** Each portal's AI chat page. */
export const CHAT_HREF: Record<Role, string> = {
  ADMIN: "/admin/chat",
  BUYER: "/dashboard/chat",
  SELLER: "/seller/chat",
  SUPPLIER: "/supplier/chat",
};

/** Each portal's saved-locations page, opened from the avatar menu. */
/** The MCP server page (avatar menu): connect your own AI tool to your insights. Not for admins. */
export const MCP_HREF: Record<Exclude<Role, "ADMIN">, string> = {
  BUYER: "/dashboard/mcp",
  SELLER: "/seller/mcp",
  SUPPLIER: "/supplier/mcp",
};

export const LOCATIONS_HREF: Record<Role, string> = {
  ADMIN: "/admin/locations",
  BUYER: "/dashboard/locations",
  SELLER: "/seller/locations",
  SUPPLIER: "/supplier/locations",
};
