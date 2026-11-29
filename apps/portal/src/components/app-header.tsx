"use client";

import { useRouter } from "next/navigation";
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
    <header className="app-header">
      <strong>{title}</strong>
      <div className="app-header-user">
        <span>
          {fullName(user)} <small>({user.email})</small>
        </span>
        <button type="button" className="btn-secondary" onClick={signOut} disabled={busy}>
          {busy ? "Signing out…" : "Sign out"}
        </button>
      </div>
    </header>
  );
}
