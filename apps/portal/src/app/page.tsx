import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";

// Entry point: signed-in users go to their portal (admin or dashboard), everyone else to login.
export default async function HomePage() {
  const session = await getSession();
  redirect(session ? session.redirectTo : "/login");
}
