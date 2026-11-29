"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import type { ApiError, AuthResponse } from "@/lib/types";

type Mode = "login" | "register";

const COPY = {
  login: {
    title: "Sign in to AgriSync",
    submit: "Sign in",
    busy: "Signing in…",
    switchText: "Don't have an account?",
    switchLink: { href: "/register", label: "Create one" },
  },
  register: {
    title: "Create your AgriSync account",
    submit: "Create account",
    busy: "Creating account…",
    switchText: "Already have an account?",
    switchLink: { href: "/login", label: "Sign in" },
  },
} as const;

/** Registration account types. Flip `enabled` (and OPEN_ACCOUNT_TYPES in the backend) to open seller sign-up. */
const ACCOUNT_TYPES = [
  { value: "BUYER", label: "Buyer", hint: "I want to buy produce", enabled: true },
  { value: "SELLER", label: "Seller", hint: "Coming soon", enabled: false },
] as const;

/** Posts to /api/auth/{login,register}; the backend sets the session cookie and says where to go. */
export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const copy = COPY[mode];
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    // Quick client-side check; the backend validates the same rule.
    if (mode === "register" && body.password !== body.confirmPassword) {
      setErrors(["Passwords do not match."]);
      return;
    }

    setBusy(true);
    setErrors([]);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const msg = (data as ApiError | null)?.message ?? `Request failed (HTTP ${res.status}).`;
        setErrors(Array.isArray(msg) ? msg : [msg]);
        return;
      }
      router.replace((data as AuthResponse).redirectTo);
      router.refresh();
    } catch {
      setErrors(["Can't reach the server. Please try again."]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <form className="auth-card" onSubmit={onSubmit}>
        <h1>{copy.title}</h1>

        {errors.length > 0 && (
          <div className="form-error" role="alert">
            {errors.map((m) => (
              <p key={m}>{m}</p>
            ))}
          </div>
        )}

        {mode === "register" && (
          <>
            <fieldset className="account-type">
              <legend>Are you a buyer or a seller?</legend>
              <div className="choice-group">
                {ACCOUNT_TYPES.map((t) => (
                  <label key={t.value} className={`choice${t.enabled ? "" : " choice-disabled"}`}>
                    <input
                      type="radio"
                      name="accountType"
                      value={t.value}
                      defaultChecked={t.value === "BUYER"}
                      disabled={!t.enabled}
                      required
                    />
                    <span>
                      <strong>{t.label}</strong>
                      <small>{t.hint}</small>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="field-row">
              <label>
                First name
                <input name="firstName" type="text" autoComplete="given-name" required maxLength={100} />
              </label>
              <label>
                Last name
                <input name="lastName" type="text" autoComplete="family-name" required maxLength={100} />
              </label>
            </div>
          </>
        )}

        <label>
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
            minLength={mode === "register" ? 8 : undefined}
          />
        </label>
        {mode === "register" && (
          <label>
            Confirm password
            <input name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} />
          </label>
        )}

        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? copy.busy : copy.submit}
        </button>

        <p className="auth-switch">
          {copy.switchText} <Link href={copy.switchLink.href}>{copy.switchLink.label}</Link>
        </p>
      </form>
    </main>
  );
}
