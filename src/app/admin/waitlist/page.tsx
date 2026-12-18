import { redirect } from "next/navigation";
import { requireSession } from "@/lib/session";
import { WaitlistManager } from "@/components/waitlist-manager";

export default async function WaitlistAdminPage() {
  const { supabase, profile } = await requireSession();

  if (!profile?.approved) {
    redirect("/pending");
  }
  if (profile.role !== "admin") {
    redirect("/dashboard");
  }

  const { data: entries, error } = await supabase
    .from("waitlist")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return <WaitlistManager entries={entries ?? []} />;
}
