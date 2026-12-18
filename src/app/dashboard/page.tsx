import { redirect } from "next/navigation";
import { requireSession } from "@/lib/session";
import { JobsDashboard } from "@/components/jobs-dashboard";

export default async function DashboardPage() {
  const { user, profile } = await requireSession();

  if (!profile?.approved) {
    redirect("/pending");
  }

  return (
    <JobsDashboard
      userEmail={user.email || ""}
      isAdmin={profile.role === "admin"}
    />
  );
}
