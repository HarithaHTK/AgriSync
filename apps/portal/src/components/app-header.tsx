"use client";

import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Toolbar } from "primereact/toolbar";
import { useState } from "react";
import { fullName, type User } from "@/lib/types";

/** Top bar for signed-in pages: portal name, the user, and sign out. */
export function AppHeader({ title, user }: { title: string; user: User }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
    router.refresh();
  }

  return (
    <Toolbar
      className="border-noround border-x-none border-top-none px-4 py-2"
      start={
        <span className="flex align-items-center gap-2 text-xl font-bold">
          <i className="pi pi-sun text-primary text-xl" aria-hidden />
          {title}
        </span>
      }
      end={
        <div className="flex align-items-center gap-3">
          <span className="hidden sm:inline">
            {fullName(user)} <small className="text-color-secondary">({user.email})</small>
          </span>
          <Button
            type="button"
            label={busy ? "Signing out…" : "Sign out"}
            icon="pi pi-sign-out"
            size="small"
            outlined
            onClick={signOut}
            loading={busy}
          />
        </div>
      }
    />
  );
}
