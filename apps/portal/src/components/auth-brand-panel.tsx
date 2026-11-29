import { LOGO_FULL } from "@/lib/nav";

/** Right-hand panel on the sign-in / register pages (lg+ screens): big centered logo, copy at the bottom. */
export function AuthBrandPanel() {
  return (
    <section className="auth-panel h-full w-full border-1 surface-border flex flex-column p-6 overflow-hidden">
      <div className="flex-1 flex align-items-center justify-content-center min-h-0">
        {/* eslint-disable-next-line @next/next/no-img-element -- logo has no fixed size; scales to the panel */}
        <img src={LOGO_FULL} alt="AgriSync" className="auth-panel-logo" />
      </div>
      <div>
        <h2 className="auth-panel-title mt-0 mb-3">From farm to buyer, in sync</h2>
        <p className="auth-panel-text m-0">
          A demand-driven agricultural supply chain platform connecting <strong>growers and buyers</strong> in one
          place.
        </p>
      </div>
    </section>
  );
}
