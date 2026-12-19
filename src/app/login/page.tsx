"use client";

import { useState, Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { ThemeToggle } from "@/components/theme-toggle";
import { useTheme } from "@/components/theme-provider";
import { AuthErrorNotice } from "@/components/auth-error-notice";
import { Loader2 } from "lucide-react";

function isEmailValid(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const { isDark, toggleTheme } = useTheme();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!isEmailValid(email)) {
      setError("Please enter a valid email address.");
      setLoading(false);
      return;
    }

    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });

    if (error) {
      setError(error.message);
    } else {
      setSent(true);
    }

    setLoading(false);
  };

  return (
    <div className="flex min-h-full flex-col">
      <header className="flex items-center justify-between px-5 py-4 sm:px-8">
        <span className="font-serif text-base text-foreground">Zaphod Jobs</span>
        <ThemeToggle isDark={isDark} onToggle={toggleTheme} />
      </header>

      <main className="flex flex-1 items-center px-5 pb-20 sm:px-8">
        <div className="mx-auto w-full max-w-md">
          <div className="rule-double" aria-hidden="true" />

          <h1 className="mt-6 font-serif text-5xl leading-none tracking-tight text-foreground">
            Zaphod Jobs
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            The register of your job search.
          </p>

          <Suspense fallback={null}>
            <AuthErrorNotice />
          </Suspense>

          {sent ? (
            <div
              role="status"
              aria-live="polite"
              className="mt-10 space-y-4 border-y border-border py-8"
            >
              {error && (
                <p
                  role="alert"
                  aria-live="assertive"
                  className="border-l-2 border-destructive pl-3 text-sm text-destructive"
                >
                  {error}
                </p>
              )}
              <h2 className="font-serif text-2xl text-foreground">
                Check your email
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                We sent a sign-in link to{" "}
                <span className="text-foreground">{email}</span>. Open it to
                come back to the register.
              </p>
              <div className="flex flex-wrap gap-5 pt-2 text-sm">
                <button
                  type="button"
                  onClick={() => {
                    setSent(false);
                    setEmail("");
                    setError("");
                  }}
                  className="cursor-pointer underline underline-offset-4 hover:decoration-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Use a different email
                </button>
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={loading}
                  aria-label={loading ? "Resending sign-in link..." : "Resend sign-in link"}
                  aria-busy={loading}
                  className="inline-flex cursor-pointer items-center gap-1.5 underline underline-offset-4 hover:decoration-2 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>Sending…</span>
                    </>
                  ) : (
                    <span>Resend link</span>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              aria-label="Sign in form"
              className="mt-10 space-y-6"
            >
              <div id="email-server-error" aria-live="assertive" role="alert">
                {error && (
                  <p className="mb-4 border-l-2 border-destructive pl-3 text-sm text-destructive">
                    {error}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="email"
                  className="block text-xs font-medium text-muted-foreground"
                >
                  Email address{" "}
                  <span aria-label="required" className="text-destructive">
                    *
                  </span>
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  aria-required="true"
                  aria-describedby={
                    error ? "email-server-error" : emailTouched && !isEmailValid(email) ? "email-validation-error" : undefined
                  }
                  aria-invalid={emailTouched && !isEmailValid(email)}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailTouched) setEmailTouched(false);
                  }}
                  onBlur={() => setEmailTouched(true)}
                  placeholder="you@example.com"
                  className={`mt-2 w-full cursor-text rounded-sm border-0 border-b bg-transparent px-0 py-2 text-base text-foreground placeholder:text-muted-foreground/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background ${
                    emailTouched && !isEmailValid(email)
                      ? "border-destructive focus:border-destructive"
                      : "border-input focus:border-foreground"
                  }`}
                />
                {emailTouched && !isEmailValid(email) && (
                  <p id="email-validation-error" className="mt-1.5 text-xs text-destructive">
                    Please enter a valid email address.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                aria-label={
                  loading ? "Sending sign-in link..." : "Send sign-in link to email"
                }
                aria-busy={loading}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-sm bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Sending…</span>
                  </>
                ) : (
                  <span>Send sign-in link</span>
                )}
              </button>

              <p className="text-xs text-muted-foreground">
                One link, no password. We&apos;ll email you a secure sign-in
                link.
              </p>

              <p className="text-xs text-muted-foreground">
                Not on the list yet?{" "}
                <Link
                  href="/join"
                  className="underline underline-offset-4 hover:decoration-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Join the waitlist
                </Link>
              </p>
            </form>
          )}

          <div className="rule-double mt-12" aria-hidden="true" />
        </div>
      </main>
    </div>
  );
}
