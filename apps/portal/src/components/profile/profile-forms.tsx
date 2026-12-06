"use client";

import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { InputText } from "primereact/inputtext";
import { Password } from "primereact/password";
import { Toast } from "primereact/toast";
import { type FormEvent, useRef, useState } from "react";
import { FormErrors } from "@/components/form-errors";
import { SectionCard } from "@/components/section-card";
import { apiRequest } from "@/lib/api";
import { ROLE_LABELS, type User } from "@/lib/types";

/** The signed-in user's profile: account details (role is read-only) and a password change. */
export function ProfileForms({ user }: { user: User }) {
  const toast = useRef<Toast>(null);
  const notify = (detail: string) => toast.current?.show({ severity: "success", summary: "Saved", detail, life: 4000 });
  return (
    <div className="grid">
      <Toast ref={toast} />
      <div className="col-12 lg:col-7">
        <DetailsForm user={user} onSaved={() => notify("Your profile was updated.")} />
      </div>
      <div className="col-12 lg:col-5">
        <PasswordForm onSaved={() => notify("Your password was changed. Other devices were signed out.")} />
      </div>
    </div>
  );
}

function DetailsForm({ user, onSaved }: { user: User; onSaved: () => void }) {
  const router = useRouter();
  const [firstName, setFirstName] = useState(user.firstName);
  const [lastName, setLastName] = useState(user.lastName);
  const [email, setEmail] = useState(user.email);
  const [currentPassword, setCurrentPassword] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const emailChanged = email.trim().toLowerCase() !== user.email;
  const dirty = firstName.trim() !== user.firstName || lastName.trim() !== user.lastName || emailChanged;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors([]);
    const res = await apiRequest<User>("PATCH", "/api/auth/me", {
      firstName,
      lastName,
      email,
      ...(emailChanged ? { currentPassword } : {}),
    });
    setBusy(false);
    if (!res.ok) return setErrors(res.errors);
    setFirstName(res.data.firstName);
    setLastName(res.data.lastName);
    setEmail(res.data.email);
    setCurrentPassword("");
    onSaved();
    router.refresh(); // the top bar's avatar and name come from the server session
  }

  return (
    <SectionCard title="Account details">
      <form className="flex flex-column gap-4" onSubmit={onSubmit}>
        <FormErrors errors={errors} />
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="firstName" className="font-medium">First name</label>
            <InputText id="firstName" value={firstName} onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" required maxLength={100} />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="lastName" className="font-medium">Last name</label>
            <InputText id="lastName" value={lastName} onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" required maxLength={100} />
          </div>
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="email" className="font-medium">Email</label>
          <InputText id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required maxLength={254} />
        </div>
        {emailChanged && (
          <div className="flex flex-column gap-2">
            <label htmlFor="emailPassword" className="font-medium">Current password</label>
            <Password
              inputId="emailPassword"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              required
              feedback={false}
              toggleMask
              className="w-full p-fluid"
              inputClassName="w-full"
            />
            <small className="text-color-secondary">Needed to change your email.</small>
          </div>
        )}
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <span className="font-medium">Role</span>
            <div className="flex align-items-center gap-2">
              <span className="app-role-badge">{ROLE_LABELS[user.role]}</span>
              <small className="text-color-secondary">Role can&apos;t be changed.</small>
            </div>
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <span className="font-medium">Member since</span>
            <span>{new Date(user.createdAt).toLocaleDateString(undefined, { dateStyle: "long" })}</span>
          </div>
        </div>
        <div>
          <Button type="submit" label="Save changes" icon="pi pi-check" loading={busy} disabled={!dirty} />
        </div>
      </form>
    </SectionCard>
  );
}

function PasswordForm({ onSaved }: { onSaved: () => void }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) return setErrors(["Passwords do not match."]);
    setBusy(true);
    setErrors([]);
    const res = await apiRequest("POST", "/api/auth/me/password", { currentPassword, newPassword, confirmPassword });
    setBusy(false);
    if (!res.ok) return setErrors(res.errors);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    onSaved();
  }

  const field = (id: string, label: string, value: string, set: (v: string) => void, autoComplete: string, feedback = false) => (
    <div className="flex flex-column gap-2">
      <label htmlFor={id} className="font-medium">{label}</label>
      <Password
        inputId={id}
        value={value}
        onChange={(e) => set(e.target.value)}
        autoComplete={autoComplete}
        required
        minLength={autoComplete === "new-password" ? 8 : undefined}
        feedback={feedback}
        toggleMask
        className="w-full p-fluid"
        inputClassName="w-full"
      />
    </div>
  );

  return (
    <SectionCard title="Change password">
      <form className="flex flex-column gap-4" onSubmit={onSubmit}>
        <FormErrors errors={errors} />
        {field("currentPassword", "Current password", currentPassword, setCurrentPassword, "current-password")}
        {field("newPassword", "New password", newPassword, setNewPassword, "new-password", true)}
        {field("confirmPassword", "Confirm new password", confirmPassword, setConfirmPassword, "new-password")}
        <div>
          <Button type="submit" label="Change password" icon="pi pi-lock" loading={busy} />
        </div>
      </form>
    </SectionCard>
  );
}
