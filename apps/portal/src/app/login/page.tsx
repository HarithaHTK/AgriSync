import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { safeReturnTo } from "@/lib/return-to";
import { redirectIfSignedIn } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in · AgriSync" };

/** `?next=/path` (set by proxy.ts) brings the user back to the page they were sent here from, e.g. an OAuth consent. */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const next = safeReturnTo((await searchParams).next);
  await redirectIfSignedIn(next);
  return <AuthForm mode="login" next={next} />;
}
