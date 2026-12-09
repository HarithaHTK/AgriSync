import type { Metadata } from "next";
import { AcceptInviteForm } from "@/components/accept-invite-form";
import { backendFetch, redirectIfSignedIn } from "@/lib/session";
import type { AccountInvitePreview } from "@/lib/types";

export const metadata: Metadata = { title: "Accept invite · AgriSync" };

/** Sign-up from an admin's account invite. Public: the token is the only key; the backend checks it again on accept. */
export default async function AcceptInvitePage({ params }: { params: Promise<{ token: string }> }) {
  await redirectIfSignedIn();
  const { token } = await params;
  let preview: AccountInvitePreview | null = null;
  if (/^[\w-]{10,200}$/.test(token)) {
    const res = await backendFetch(`/api/auth/invites/${encodeURIComponent(token)}`).catch(() => null);
    if (res?.ok) preview = (await res.json()) as AccountInvitePreview;
  }
  return <AcceptInviteForm token={token} preview={preview} />;
}
