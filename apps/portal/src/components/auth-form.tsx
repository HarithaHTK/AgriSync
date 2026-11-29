"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Card } from "primereact/card";
import { InputText } from "primereact/inputtext";
import { Password } from "primereact/password";
import { RadioButton } from "primereact/radiobutton";
import { type FormEvent, useState } from "react";
import { LOGO_FULL } from "@/lib/nav";
import type { ApiError, AuthResponse } from "@/lib/types";
import { FormErrors } from "./form-errors";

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

type AccountType = (typeof ACCOUNT_TYPES)[number]["value"];

/** Posts to /api/auth/{login,register}; the backend sets the session cookie and says where to go. */
export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const copy = COPY[mode];
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [accountType, setAccountType] = useState<AccountType>("BUYER");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body: Record<string, FormDataEntryValue> = Object.fromEntries(new FormData(e.currentTarget));
    if (mode === "register") {
      body.accountType = accountType;
      // Quick client-side check; the backend validates the same rule.
      if (body.password !== body.confirmPassword) {
        setErrors(["Passwords do not match."]);
        return;
      }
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
    <main className="flex align-items-center justify-content-center min-h-screen p-3">
      <Card
        className="w-full"
        header={
          <div className="flex justify-content-center pt-4 px-4">
            <span className="brand-logo-badge">
              {/* eslint-disable-next-line @next/next/no-img-element -- logo has no fixed size; height-bound */}
              <img src={LOGO_FULL} alt="AgriSync" style={{ height: 72, maxWidth: "100%", objectFit: "contain" }} />
            </span>
          </div>
        }
        title={<span className="block text-center">{copy.title}</span>}
        style={{ maxWidth: mode === "register" ? 480 : 400 }}
      >
        <form className="flex flex-column gap-3" onSubmit={onSubmit}>
          <FormErrors errors={errors} />

          {mode === "register" && (
            <>
              <fieldset className="border-none p-0 m-0 flex flex-column gap-2">
                <legend className="mb-2 font-medium">Are you a buyer or a seller?</legend>
                <div className="grid">
                  {ACCOUNT_TYPES.map((t) => (
                    <div key={t.value} className="col-6">
                      <label
                        htmlFor={`accountType-${t.value}`}
                        className={`flex align-items-center gap-2 p-3 border-1 border-round surface-border ${
                          t.enabled ? "cursor-pointer" : "opacity-60 cursor-auto"
                        } ${accountType === t.value ? "border-primary" : ""}`}
                      >
                        <RadioButton
                          inputId={`accountType-${t.value}`}
                          value={t.value}
                          checked={accountType === t.value}
                          disabled={!t.enabled}
                          onChange={(ev) => setAccountType(ev.value as AccountType)}
                        />
                        <span className="flex flex-column">
                          <strong>{t.label}</strong>
                          <small className="text-color-secondary">{t.hint}</small>
                        </span>
                      </label>
                    </div>
                  ))}
                </div>
              </fieldset>

              <div className="grid">
                <div className="col-12 sm:col-6 flex flex-column gap-2">
                  <label htmlFor="firstName">First name</label>
                  <InputText id="firstName" name="firstName" autoComplete="given-name" required maxLength={100} />
                </div>
                <div className="col-12 sm:col-6 flex flex-column gap-2">
                  <label htmlFor="lastName">Last name</label>
                  <InputText id="lastName" name="lastName" autoComplete="family-name" required maxLength={100} />
                </div>
              </div>
            </>
          )}

          <div className="flex flex-column gap-2">
            <label htmlFor="email">Email</label>
            <InputText id="email" name="email" type="email" autoComplete="email" required />
          </div>
          <div className="flex flex-column gap-2">
            <label htmlFor="password">Password</label>
            <Password
              inputId="password"
              name="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              required
              minLength={mode === "register" ? 8 : undefined}
              feedback={mode === "register"}
              toggleMask
              className="w-full p-fluid"
              inputClassName="w-full"
            />
          </div>
          {mode === "register" && (
            <div className="flex flex-column gap-2">
              <label htmlFor="confirmPassword">Confirm password</label>
              <Password
                inputId="confirmPassword"
                name="confirmPassword"
                autoComplete="new-password"
                required
                minLength={8}
                feedback={false}
                toggleMask
                className="w-full p-fluid"
                inputClassName="w-full"
              />
            </div>
          )}

          <Button type="submit" label={busy ? copy.busy : copy.submit} loading={busy} className="w-full" />

          <p className="m-0 text-center text-color-secondary">
            {copy.switchText} <Link href={copy.switchLink.href}>{copy.switchLink.label}</Link>
          </p>
        </form>
      </Card>
    </main>
  );
}
