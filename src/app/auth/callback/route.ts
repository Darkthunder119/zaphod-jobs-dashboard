import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_REDIRECT_PATHS = ["/dashboard", "/"];

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/dashboard";

  const safeNext = ALLOWED_REDIRECT_PATHS.includes(next) ? next : "/dashboard";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error("Auth callback error:", error);
      return NextResponse.redirect(`${origin}/login?error=auth`);
    }
    // First successful sign-in moves an approved waitlist entry to "joined".
    const { error: joinedError } = await supabase.rpc("mark_waitlist_joined");
    if (joinedError) {
      console.error("Failed to mark waitlist joined:", joinedError);
    }
    return NextResponse.redirect(`${origin}${safeNext}`);
  }

  return NextResponse.redirect(`${origin}/login?error=auth`);
}
