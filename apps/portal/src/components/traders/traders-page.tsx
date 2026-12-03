import { Message } from "primereact/message";
import { PageHeader } from "@/components/page-header";
import { backendFetch } from "@/lib/session";
import type { Trader, User } from "@/lib/types";
import { TradersView } from "./traders-view";

const INTRO: Record<string, string> = {
  "/dashboard":
    "Everyone you buy from and sell to. Saved traders are offered when you add a supply to a demand. Invite traders who aren't on AgriSync yet so they can see your demands and send you requests.",
  "/seller":
    "Everyone you buy from and sell to: buyers you supply, and sellers and suppliers you buy from. Invite traders who aren't on AgriSync yet so you can deal with them here.",
  "/supplier":
    "Everyone you sell to and buy from. Invite traders who aren't on AgriSync yet so they can find your produce on the market.",
};

/** Shared body of the Traders page in every portal (server component). */
export async function TradersPage({ user, basePath }: { user: User; basePath: "/dashboard" | "/seller" | "/supplier" }) {
  const res = await backendFetch("/api/traders").catch(() => null);
  const traders = res?.ok ? ((await res.json()) as Trader[]) : [];
  return (
    <>
      <PageHeader
        title="Traders"
        subtitle="Buyers, sellers and suppliers you deal with, and people to invite"
        breadcrumbs={[{ label: "Dashboard", href: basePath }, { label: "Traders" }]}
      />
      {!res?.ok && (
        <Message
          severity="error"
          text={`Could not load your traders${res?.status ? ` (HTTP ${res.status})` : ""}.`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <TradersView traders={traders} inviterName={`${user.firstName} ${user.lastName}`} intro={INTRO[basePath]} />
    </>
  );
}
