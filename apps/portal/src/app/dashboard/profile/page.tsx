import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ProfileForms } from "@/components/profile/profile-forms";
import { requireBuyer } from "@/lib/session";

export const metadata: Metadata = { title: "Profile · AgriSync" };

/** The signed-in buyer's own profile, opened from the avatar menu. */
export default async function BuyerProfilePage() {
  const { user } = await requireBuyer();
  return (
    <>
      <PageHeader title="Profile" subtitle="Your account details" />
      <ProfileForms user={user} />
    </>
  );
}
