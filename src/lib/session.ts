import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Loads the signed-in user and their profile, redirecting to /login when there
 * is no session. Callers decide what to do with approval and role.
 */
export async function requireSession() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, role, approved")
    .eq("id", user.id)
    .maybeSingle();

  return { supabase, user, profile };
}
