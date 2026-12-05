/** Tabs on the seller's Supply & demand, kept in `?tab=`. Lives here (not in the client component) so the server page can read it. */
export const SELLER_SD_TABS = ["demand", "supply", "requests"] as const;
export type SellerSdTab = (typeof SELLER_SD_TABS)[number];

/** The `?tab=` value as a tab, or Demand. */
export const sellerSdTabOf = (raw: string | string[] | undefined): SellerSdTab =>
  (SELLER_SD_TABS as readonly string[]).includes(raw as string) ? (raw as SellerSdTab) : "demand";
