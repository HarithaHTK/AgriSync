import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ConsentCard, ConsentProblem } from "@/components/mcp/consent-card";
import { backendFetch, getSession } from "@/lib/session";
import type { ApiError, OAuthConsent } from "@/lib/types";

export const metadata: Metadata = { title: "Allow access · AgriSync" };

/** The authorization request parameters, passed through from /api/oauth/authorize and sent back on Allow/Deny. */
const PARAMS = ["client_id", "redirect_uri", "response_type", "code_challenge", "code_challenge_method", "state", "scope", "resource"] as const;

/**
 * OAuth consent for the MCP server: an AI tool asked to read the user's insights. The backend has already checked the
 * request (/api/oauth/authorize); this page signs the user in if needed and asks them to allow or deny it.
 */
export default async function OAuthConsentPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const sp = await searchParams;
  if (typeof sp.error_description === "string") return <ConsentProblem message={sp.error_description} />;

  const params: Record<string, string> = {};
  for (const key of PARAMS) if (typeof sp[key] === "string") params[key] = sp[key];
  const query = new URLSearchParams(params).toString();

  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(`/oauth/consent?${query}`)}`);
  if (session.user.role === "ADMIN") {
    return <ConsentProblem message="Admin accounts can't connect AI tools. Sign in with a buyer, seller or supplier account." />;
  }

  const res = await backendFetch(`/api/oauth/authorize/consent?${query}`).catch(() => null);
  if (!res?.ok) {
    const body = (await res?.json().catch(() => null)) as (ApiError & { error_description?: string }) | null;
    const message = body?.error_description ?? (typeof body?.message === "string" ? body.message : null);
    return <ConsentProblem message={message ?? "This sign-in link isn't valid any more. Start again from your AI tool."} />;
  }
  const details = (await res.json()) as OAuthConsent;
  return <ConsentCard details={details} params={params} user={session.user} />;
}
