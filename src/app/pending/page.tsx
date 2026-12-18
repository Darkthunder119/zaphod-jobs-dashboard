import { redirect } from "next/navigation";
import Link from "next/link";
import { requireSession } from "@/lib/session";
import { SignOutButton } from "@/components/sign-out-button";

export default async function PendingPage() {
  const { supabase, user, profile } = await requireSession();

  if (profile?.approved) {
    redirect("/dashboard");
  }

  // RLS only exposes the caller's own waitlist row.
  const { data: entry } = await supabase
    .from("waitlist")
    .select("status")
    .maybeSingle();

  const status = entry?.status;
  const isRejected = status === "rejected";
  const isWaitlisted =
    status === "pending" || status === "approved" || status === "joined";

  return (
    <div className="flex min-h-full flex-col">
      <header className="flex items-center justify-between px-5 py-4 sm:px-8">
        <span className="font-serif text-base text-foreground">Zaphod Jobs</span>
        <SignOutButton />
      </header>

      <main className="flex flex-1 items-center px-5 pb-20 sm:px-8">
        <div className="mx-auto w-full max-w-md">
          <div className="rule-double" aria-hidden="true" />

          <h1 className="mt-6 font-serif text-4xl leading-tight tracking-tight text-foreground">
            {isRejected
              ? "Access not approved"
              : isWaitlisted
                ? "You're on the waitlist"
                : "No access yet"}
          </h1>

          <div className="mt-4 space-y-4 text-sm leading-relaxed text-muted-foreground">
            {isRejected ? (
              <p>
                Your request for access wasn&apos;t approved. If you think this
                is a mistake, reply to the email address that invited you.
              </p>
            ) : isWaitlisted ? (
              <p>
                We review every request by hand. If there&apos;s a fit,
                we&apos;ll email you an invite at{" "}
                <span className="text-foreground">{user.email}</span>.
              </p>
            ) : (
              <>
                <p>
                  You&apos;re signed in as{" "}
                  <span className="text-foreground">{user.email}</span>, but
                  you&apos;re not on the waitlist yet.
                </p>
                <p>
                  <Link
                    href="/join"
                    className="text-foreground underline underline-offset-4 hover:decoration-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Join the waitlist
                  </Link>{" "}
                  and we&apos;ll review your request.
                </p>
              </>
            )}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-5 text-sm">
            <Link
              href="/login"
              className="underline underline-offset-4 hover:decoration-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Use a different email
            </Link>
          </div>

          <div className="rule-double mt-12" aria-hidden="true" />
        </div>
      </main>
    </div>
  );
}
