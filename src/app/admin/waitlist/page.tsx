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

  const [{ data: entries, error }, { data: profiles, error: profilesError }] =
    await Promise.all([
      supabase.from("waitlist").select("*").order("created_at", { ascending: false }),
      supabase.from("profiles").select("email"),
    ]);

  if (error) {
    throw new Error(error.message);
  }
  if (profilesError) {
    throw new Error(profilesError.message);
  }

  return (
    <WaitlistManager
      entries={entries ?? []}
      accountEmails={(profiles ?? []).map((profile) => profile.email)}
    />
  );
}
