import { LOGO_FULL } from "@/lib/nav";

/** Right-hand panel on the sign-in / register pages (lg+ screens). Colors come from the theme. */
export function AuthBrandPanel() {
  return (
    <section className="auth-panel h-full w-full border-1 surface-border flex flex-column px-6 py-8 overflow-hidden">
      <span className="brand-logo-badge align-self-start">
        {/* eslint-disable-next-line @next/next/no-img-element -- logo has no fixed size; height-bound */}
        <img src={LOGO_FULL} alt="AgriSync" style={{ height: 64, objectFit: "contain" }} />
      </span>
      <h2 className="auth-panel-title mt-5 mb-3">From farm to buyer, in sync</h2>
      <p className="auth-panel-text m-0">
        A demand-driven agricultural supply chain platform connecting <strong>growers and buyers</strong> in one
        place.
      </p>
    </section>
  );
}
