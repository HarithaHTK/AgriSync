import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ProfileForms } from "@/components/profile/profile-forms";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Profile · AgriSync" };

/** The signed-in admin's own profile, opened from the avatar menu. */
export default async function AdminProfilePage() {
  const { user } = await requireAdmin();
  return (
    <>
      <PageHeader title="Profile" subtitle="Your account details" />
      <ProfileForms user={user} />
    </>
  );
}
