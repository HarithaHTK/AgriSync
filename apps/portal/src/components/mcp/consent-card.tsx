"use client";

import Link from "next/link";
import { Button } from "primereact/button";
import { Card } from "primereact/card";
import { Message } from "primereact/message";
import { type ReactNode, useState } from "react";
import { apiRequest } from "@/lib/api";
import { LOGO_FULL } from "@/lib/nav";
import { fullName, ROLE_LABELS, type OAuthConsent, type User } from "@/lib/types";
import { FormErrors } from "../form-errors";

/** What each scope lets the AI tool do, in plain words. */
const SCOPE_TEXT: Record<string, string[]> = {
  "insights:read": [
    "Read your Business, Stocks, Market and Weather insights",
    "See weather and flood warnings for your places",
  ],
};

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="auth-page flex align-items-center justify-content-center min-h-screen p-3">
      <Card className="auth-card w-full" style={{ maxWidth: 460 }}>
        <div className="flex flex-column gap-4">
          <div className="flex justify-content-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo has no fixed size; height-bound */}
            <img src={LOGO_FULL} alt="AgriSync" style={{ height: 56, maxWidth: "100%", objectFit: "contain" }} />
          </div>
          {children}
        </div>
      </Card>
    </main>
  );
}

/** A request we can't act on (unknown tool, bad link, admin account): explain, never redirect. */
export function ConsentProblem({ message }: { message: string }) {
  return (
    <Shell>
      <h1 className="auth-title text-center m-0">Can't connect this AI tool</h1>
      <Message severity="error" className="w-full justify-content-start" text={message} />
      <Link href="/" className="text-center">Go to AgriSync</Link>
    </Shell>
  );
}

/** Allow / Deny for an AI tool asking to read the signed-in user's insights over MCP. */
export function ConsentCard({ details, params, user }: { details: OAuthConsent; params: Record<string, string>; user: User }) {
  const [busy, setBusy] = useState<"allow" | "deny" | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  async function decide(approve: boolean) {
    setBusy(approve ? "allow" : "deny");
    setErrors([]);
    const res = await apiRequest<{ redirectTo: string }>("POST", "/api/oauth/authorize/decision", { ...params, approve });
    if (!res.ok) {
      setBusy(null);
      setErrors(res.errors);
      return;
    }
    // Back to the AI tool (possibly another site or a desktop app's own scheme).
    window.location.assign(res.data.redirectTo);
  }

  const abilities = details.scopes.flatMap((s) => SCOPE_TEXT[s] ?? [s]);
  return (
    <Shell>
      <div className="flex flex-column gap-2 text-center">
        <h1 className="auth-title m-0">Allow {details.clientName}?</h1>
        <p className="m-0 text-color-secondary line-height-3">
          <strong>{details.clientName}</strong> wants to connect to your AgriSync account through the MCP server.
        </p>
      </div>
      <FormErrors errors={errors} />
      <div className="border-1 surface-border border-round p-3 flex flex-column gap-2">
        <span className="font-medium">It will be able to:</span>
        <ul className="m-0 pl-3 flex flex-column gap-1 line-height-3">
          {abilities.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
        <span className="font-medium mt-2">It won't be able to:</span>
        <ul className="m-0 pl-3 flex flex-column gap-1 line-height-3">
          <li>Change, create or delete anything</li>
          <li>See your password</li>
        </ul>
      </div>
      <small className="text-color-secondary line-height-3">
        Signed in as {fullName(user)} ({ROLE_LABELS[user.role]}, {user.email}). You'll be sent back to{" "}
        <strong>{details.redirectHost}</strong>. You can disconnect it any time from the avatar menu → MCP server.
      </small>
      <div className="flex gap-2">
        <Button
          type="button"
          label="Deny"
          severity="secondary"
          outlined
          className="flex-1"
          onClick={() => decide(false)}
          loading={busy === "deny"}
          disabled={busy !== null}
        />
        <Button
          type="button"
          label="Allow"
          icon="pi pi-check"
          className="flex-1"
          onClick={() => decide(true)}
          loading={busy === "allow"}
          disabled={busy !== null}
          autoFocus
        />
      </div>
    </Shell>
  );
}
