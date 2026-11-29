import { LOGO_FULL } from "@/lib/nav";

/** Right-hand panel on the sign-in / register pages (lg+ screens): large logo with centered copy below it. */
export function AuthBrandPanel() {
  return (
    <section className="auth-panel h-full w-full border-1 surface-border flex flex-column align-items-center justify-content-center text-center p-6 overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element -- logo has no fixed size; scales to the panel */}
      <img src={LOGO_FULL} alt="AgriSync" className="auth-panel-logo" />
      <h2 className="auth-panel-title auth-gradient-text mt-5 mb-3">From farm to buyer, in sync</h2>
      <p className="auth-panel-text auth-gradient-text m-0">
        A demand-driven agricultural supply chain platform connecting <strong>growers and buyers</strong> in one
        place.
      </p>
    </section>
  );
}
