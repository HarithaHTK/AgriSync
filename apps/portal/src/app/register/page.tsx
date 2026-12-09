import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { redirectIfSignedIn } from "@/lib/session";

export const metadata: Metadata = { title: "Create account · AgriSync" };

/** Sign-up. */
export default async function RegisterPage() {
  await redirectIfSignedIn();
  return <AuthForm mode="register" />;
}
