import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { JobsDashboard } from "@/components/jobs-dashboard";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return <JobsDashboard userEmail={user.email || ""} />;
}
