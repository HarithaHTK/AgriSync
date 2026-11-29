import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { requireUser } from "@/lib/session";
import { ROLE_LABELS } from "@/lib/types";

export const metadata: Metadata = { title: "Dashboard · AgriSync" };

/** Portal dashboard for buyers and sellers. Admins are redirected to /admin. */
export default async function DashboardPage() {
  const { user } = await requireUser();

  return (
    <>
      <AppHeader title="AgriSync Portal" user={user} />
      <main>
        <h1>Welcome, {user.firstName}</h1>
        <section className="card">
          <h2>Your account</h2>
          <dl>
            <div className="row">
              <dt>Name</dt>
              <dd>
                {user.firstName} {user.lastName}
              </dd>
            </div>
            <div className="row">
              <dt>Account type</dt>
              <dd>{ROLE_LABELS[user.role]}</dd>
            </div>
            <div className="row">
              <dt>Email</dt>
              <dd>{user.email}</dd>
            </div>
            <div className="row">
              <dt>Member since</dt>
              <dd>{new Date(user.createdAt).toLocaleDateString()}</dd>
            </div>
          </dl>
        </section>
      </main>
    </>
  );
}
