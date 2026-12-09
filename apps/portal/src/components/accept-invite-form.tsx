"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Card } from "primereact/card";
import { InputText } from "primereact/inputtext";
import { Message } from "primereact/message";
import { Password } from "primereact/password";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import { resetAssistant } from "@/lib/assistant";
import { LOGO_FULL } from "@/lib/nav";
import { type AccountInvitePreview, type AuthResponse, ROLE_LABELS } from "@/lib/types";
import { AuthBrandPanel } from "./auth-brand-panel";
import { FormErrors } from "./form-errors";

/**
 * Creates the invited account: email and role come from the invite; the person sets their name and password.
 * Same layout as the sign-in and sign-up pages.
 */
export function AcceptInviteForm({ token, preview }: { token: string; preview: AccountInvitePreview | null }) {
  const router = useRouter();
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    if (body.password !== body.confirmPassword) return setErrors(["Passwords do not match."]);
    setBusy(true);
    setErrors([]);
    const result = await apiRequest<AuthResponse>("POST", `/api/auth/invites/${encodeURIComponent(token)}/accept`, body);
    if (!result.ok) {
      setBusy(false);
      return setErrors(result.errors);
    }
    resetAssistant();
    router.replace(result.data.redirectTo);
    router.refresh();
  }

  return (
    <main className="auth-page grid m-0 min-h-screen">
      <div className="col-12 lg:col-6 flex flex-column align-items-center justify-content-center p-3 md:p-5">
        <Card className="auth-card w-full" style={{ maxWidth: 500 }}>
          <div className="flex flex-column gap-4">
            <div className="flex justify-content-center">
              {/* eslint-disable-next-line @next/next/no-img-element -- logo has no fixed size; height-bound */}
              <img src={LOGO_FULL} alt="AgriSync" style={{ height: 64, maxWidth: "100%", objectFit: "contain" }} />
            </div>
            <h1 className="auth-title text-center m-0">{preview ? "Accept your invitation" : "Invite link not valid"}</h1>

            {!preview ? (
              <>
                <Message
                  severity="warn"
                  text="This invite link has expired, was already used, or was revoked. Ask an administrator for a new one."
                  className="w-full justify-content-start"
                />
                <Link href="/login" className="w-full">
                  <Button type="button" label="Go to sign in" className="w-full" />
                </Link>
              </>
            ) : (
              <form className="flex flex-column gap-4" onSubmit={onSubmit}>
                <Message
                  severity="success"
                  icon="pi pi-envelope"
                  text={`You're invited to join AgriSync as a ${ROLE_LABELS[preview.role].toLowerCase()}. Choose your password to finish.`}
                  className="w-full justify-content-start"
                />
                <FormErrors errors={errors} />

                <div className="flex flex-column gap-2">
                  <label htmlFor="email" className="font-medium">Email</label>
                  <InputText id="email" value={preview.email} readOnly disabled autoComplete="email" />
                </div>

                <div className="grid -my-2">
                  <div className="col-12 sm:col-6 flex flex-column gap-2">
                    <label htmlFor="firstName" className="font-medium">First name</label>
                    <InputText
                      id="firstName"
                      name="firstName"
                      autoComplete="given-name"
                      defaultValue={preview.firstName ?? undefined}
                      required
                      maxLength={100}
                    />
                  </div>
                  <div className="col-12 sm:col-6 flex flex-column gap-2">
                    <label htmlFor="lastName" className="font-medium">Last name</label>
                    <InputText
                      id="lastName"
                      name="lastName"
                      autoComplete="family-name"
                      defaultValue={preview.lastName ?? undefined}
                      required
                      maxLength={100}
                    />
                  </div>
                </div>

                <div className="flex flex-column gap-2">
                  <label htmlFor="password" className="font-medium">Password</label>
                  <Password
                    inputId="password"
                    name="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    toggleMask
                    className="w-full p-fluid"
                    inputClassName="w-full"
                  />
                </div>
                <div className="flex flex-column gap-2">
                  <label htmlFor="confirmPassword" className="font-medium">Confirm password</label>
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

                <Button type="submit" label={busy ? "Creating account…" : "Create account"} loading={busy} className="w-full" />
                <p className="m-0 text-center text-color-secondary">
                  Already have an account?{" "}
                  <Link href="/login" className="auth-strong-link">Sign In</Link>
                </p>
              </form>
            )}
          </div>
        </Card>
      </div>

      <div className="hidden lg:flex lg:col-6 p-4">
        <AuthBrandPanel />
      </div>
    </main>
  );
}
