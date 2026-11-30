import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { backendFetch, redirectIfSignedIn } from "@/lib/session";
import type { InvitePreview } from "@/lib/types";

export const metadata: Metadata = { title: "Create account · AgriSync" };

/** Sign-up. `?invite=<token>` comes from a buyer's supplier invite: it pre-fills a seller sign-up linked to them. */
export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await redirectIfSignedIn();
  const { invite: raw } = await searchParams;
  const token = typeof raw === "string" && /^[\w-]{10,100}$/.test(raw) ? raw : null;
  let invite: { token: string; preview: InvitePreview } | undefined;
  if (token) {
    const res = await backendFetch(`/api/supplier-invites/${encodeURIComponent(token)}`).catch(() => null);
    if (res?.ok) invite = { token, preview: (await res.json()) as InvitePreview };
  }
  return <AuthForm mode="register" invite={invite} />;
}
