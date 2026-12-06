"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Card } from "primereact/card";
import { Checkbox } from "primereact/checkbox";
import { Divider } from "primereact/divider";
import { InputText } from "primereact/inputtext";
import { Message } from "primereact/message";
import { Password } from "primereact/password";
import { RadioButton } from "primereact/radiobutton";
import { type FormEvent, useState } from "react";
import { resetAssistant } from "@/lib/assistant";
import { LOGO_FULL } from "@/lib/nav";
import type { ApiError, AuthResponse, InvitePreview } from "@/lib/types";
import { AuthBrandPanel } from "./auth-brand-panel";
import { FormErrors } from "./form-errors";

type Mode = "login" | "register";

const COPY = {
  login: {
    title: "Sign in to AgriSync",
    google: "Sign in with Google",
    busy: "Signing in…",
    switchText: "Don't have an account?",
    switchLink: { href: "/register", label: "Sign Up" },
  },
  register: {
    title: "Sign up to AgriSync",
    google: "Sign up with Google",
    busy: "Creating account…",
    switchText: "Already have an account?",
    switchLink: { href: "/login", label: "Sign In" },
  },
} as const;

/** Registration account types. `enabled` must match OPEN_ACCOUNT_TYPES in the backend. */
const ACCOUNT_TYPES = [
  { value: "BUYER", label: "Buyer", hint: "I want to buy produce", enabled: true },
  { value: "SELLER", label: "Seller", hint: "I want to sell produce", enabled: true },
  { value: "SUPPLIER", label: "Supplier", hint: "I grow or produce goods", enabled: true },
] as const;

type AccountType = (typeof ACCOUNT_TYPES)[number]["value"];

// Placeholders for features the backend doesn't have yet (no OAuth, password reset, or policy page).
const NOT_YET = {
  google: "Google sign-in isn't available yet.",
  forgot: "Password reset isn't available yet. Contact an admin.",
  privacy: "The Privacy Policy page isn't available yet.",
};

/**
 * Posts to /api/auth/{login,register}; the backend sets the session cookie and says where to go.
 * "Remember me" and the privacy checkbox are controlled and have no `name`, so they are never sent.
 */
export function AuthForm({
  mode,
  invite,
  next,
}: {
  mode: Mode;
  invite?: { token: string; preview: InvitePreview };
  /** Where to go after signing in instead of the user's home (already checked with safeReturnTo). */
  next?: string | null;
}) {
  const router = useRouter();
  const copy = COPY[mode];
  const [errors, setErrors] = useState<string[]>([]);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // An invite link from a buyer is always a seller sign-up.
  const [accountType, setAccountType] = useState<AccountType>(invite ? "SELLER" : "BUYER");
  const [inviteFirst, ...inviteRest] = (invite?.preview.name ?? "").trim().split(/\s+/);
  const [rememberMe, setRememberMe] = useState(false);
  const [agreed, setAgreed] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setInfo(null);
    const body: Record<string, FormDataEntryValue> = Object.fromEntries(new FormData(e.currentTarget));
    if (mode === "register") {
      body.accountType = accountType;
      if (invite) body.inviteToken = invite.token;
      // Quick client-side checks; the backend validates the password rule too.
      if (body.password !== body.confirmPassword) {
        setErrors(["Passwords do not match."]);
        return;
      }
      if (!agreed) {
        setErrors(["Please agree to the Privacy Policy."]);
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
      // A fresh sign-in: the assistant greets again and starts a new conversation.
      resetAssistant();
      router.replace(next ?? (data as AuthResponse).redirectTo);
      router.refresh();
    } catch {
      setErrors(["Can't reach the server. Please try again."]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page grid m-0 min-h-screen">
      <div className="col-12 lg:col-6 flex flex-column align-items-center justify-content-center p-3 md:p-5">
        <Card className="auth-card w-full" style={{ maxWidth: mode === "register" ? 500 : 460 }}>
          <form className="flex flex-column gap-4" onSubmit={onSubmit}>
            <div className="flex justify-content-center">
              {/* eslint-disable-next-line @next/next/no-img-element -- logo has no fixed size; height-bound */}
              <img src={LOGO_FULL} alt="AgriSync" style={{ height: 64, maxWidth: "100%", objectFit: "contain" }} />
            </div>
            <h1 className="auth-title text-center m-0">{copy.title}</h1>

            {invite && (
              <Message
                severity="success"
                icon="pi pi-envelope"
                text={`${invite.preview.buyerName} invited you to supply them on AgriSync. Create your seller account to see their demands and send supply requests.`}
                className="w-full justify-content-start"
              />
            )}
            <FormErrors errors={errors} />
            {info && <Message severity="info" text={info} className="w-full justify-content-start" />}

            <Button
              type="button"
              outlined
              severity="secondary"
              className="w-full justify-content-center gap-2 auth-google"
              onClick={() => setInfo(NOT_YET.google)}
            >
              <GoogleMark />
              <span className="font-medium">{copy.google}</span>
            </Button>

            <Divider align="center" className="my-0">
              <span className="text-color-secondary text-sm">OR</span>
            </Divider>

            {mode === "register" && (
              <>
                <fieldset className="border-none p-0 m-0 flex flex-column gap-2">
                  <legend className="mb-2 font-medium">What best describes you?</legend>
                  <div className="grid">
                    {ACCOUNT_TYPES.map((t) => (
                      <div key={t.value} className="col-12 py-1">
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
                            disabled={!t.enabled || (!!invite && t.value !== "SELLER")}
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

                <div className="grid -my-2">
                  <div className="col-12 sm:col-6 flex flex-column gap-2">
                    <label htmlFor="firstName" className="font-medium">First name</label>
                    <InputText
                      id="firstName"
                      name="firstName"
                      placeholder="First name"
                      autoComplete="given-name"
                      defaultValue={inviteFirst || undefined}
                      required
                      maxLength={100}
                    />
                  </div>
                  <div className="col-12 sm:col-6 flex flex-column gap-2">
                    <label htmlFor="lastName" className="font-medium">Last name</label>
                    <InputText
                      id="lastName"
                      name="lastName"
                      placeholder="Last name"
                      autoComplete="family-name"
                      defaultValue={inviteRest.join(" ") || undefined}
                      required
                      maxLength={100}
                    />
                  </div>
                </div>
              </>
            )}

            <div className="flex flex-column gap-2">
              <label htmlFor="email" className="font-medium">Email</label>
              <InputText
                id="email"
                name="email"
                type="email"
                placeholder="Your email"
                autoComplete="email"
                defaultValue={invite?.preview.email ?? undefined}
                required
              />
            </div>

            <div className="flex flex-column gap-2">
              <div className="flex justify-content-between align-items-center">
                <label htmlFor="password" className="font-medium">Password</label>
                {mode === "login" && (
                  <button type="button" className="auth-link-button" onClick={() => setInfo(NOT_YET.forgot)}>
                    Forgot Password?
                  </button>
                )}
              </div>
              <Password
                inputId="password"
                name="password"
                placeholder="Your password"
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
                <label htmlFor="confirmPassword" className="font-medium">Confirm Password</label>
                <Password
                  inputId="confirmPassword"
                  name="confirmPassword"
                  placeholder="Confirm your password"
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

            {mode === "login" ? (
              <div className="flex align-items-center gap-2">
                <Checkbox inputId="rememberMe" checked={rememberMe} onChange={(e) => setRememberMe(!!e.checked)} />
                <label htmlFor="rememberMe" className="text-color-secondary cursor-pointer">
                  Remember me
                </label>
              </div>
            ) : (
              <div className="flex align-items-center gap-2">
                <Checkbox inputId="agree" checked={agreed} onChange={(e) => setAgreed(!!e.checked)} />
                <label htmlFor="agree" className="text-color-secondary cursor-pointer">
                  I agree to the{" "}
                  <a
                    href="#"
                    className="auth-strong-link"
                    onClick={(e) => {
                      e.preventDefault();
                      setInfo(NOT_YET.privacy);
                    }}
                  >
                    Privacy Policy
                  </a>
                </label>
              </div>
            )}

            <Button type="submit" label={busy ? copy.busy : "Continue"} loading={busy} className="w-full" />

            <p className="m-0 text-center text-color-secondary">
              {copy.switchText}{" "}
              <Link href={copy.switchLink.href} className="auth-strong-link">
                {copy.switchLink.label}
              </Link>
            </p>
          </form>
        </Card>
      </div>

      <div className="hidden lg:flex lg:col-6 p-4">
        <AuthBrandPanel />
      </div>
    </main>
  );
}

/** Google's multicolor "G", as used on standard "Sign in with Google" buttons. */
function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden focusable="false">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
