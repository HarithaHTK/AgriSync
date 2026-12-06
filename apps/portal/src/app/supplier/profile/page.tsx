import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ProfileForms } from "@/components/profile/profile-forms";
import { requireSupplier } from "@/lib/session";

export const metadata: Metadata = { title: "Profile · AgriSync" };

/** The signed-in supplier's own profile, opened from the avatar menu. */
export default async function SupplierProfilePage() {
  const { user } = await requireSupplier();
  return (
    <>
      <PageHeader title="Profile" subtitle="Your account details" />
      <ProfileForms user={user} />
    </>
  );
}
