import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { redirectIfSignedIn } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in · AgriSync" };

export default async function LoginPage() {
  await redirectIfSignedIn();
  return <AuthForm mode="login" />;
}
