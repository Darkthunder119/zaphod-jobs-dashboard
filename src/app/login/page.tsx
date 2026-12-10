"use client";

import { useState, useRef, useMemo, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { ParticleGrid } from "@/components/particle-grid";
import { ThemeToggle } from "@/components/theme-toggle";
import { useTheme } from "@/components/theme-provider";
import { Mail, Loader2, ArrowRight } from "lucide-react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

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
  const containerRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      // Title animation
      gsap.fromTo(
        titleRef.current?.children || [],
        { y: 40, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 1,
          stagger: 0.15,
          ease: "power3.out",
          delay: 0.2,
        }
      );

      // Form animation
      gsap.fromTo(
        formRef.current,
        { y: 30, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.8,
          ease: "power3.out",
          delay: 0.6,
        }
      );
    },
    { scope: containerRef }
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    // Client-side validation guard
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
    <div ref={containerRef} className="relative min-h-full">
      {/* Particle background */}
      <ParticleGrid isDark={isDark} className="z-0" />

      {/* Theme toggle */}
      <div className="absolute top-4 right-4 z-20">
        <ThemeToggle isDark={isDark} onToggle={toggleTheme} />
      </div>

      {/* Content */}
      <div className="relative z-10 flex min-h-full flex-col items-center justify-center px-4 py-12">
        <div className="w-full max-w-md space-y-8">
          <div ref={titleRef} className="text-center">
            <h1 className="text-4xl font-bold tracking-tight text-foreground">
              Zaphod Jobs
            </h1>
            <p className="mt-3 text-base text-muted-foreground">
              Track and manage your job search
            </p>
          </div>

          <div ref={formRef}>
            {sent ? (
              <div
                role="status"
                aria-live="polite"
                className="space-y-4 rounded-lg border border-green-200 bg-green-50/90 p-6 text-center backdrop-blur-sm dark:border-green-900 dark:bg-green-950/90"
              >
                {error && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
                  >
                    {error}
                  </div>
                )}
                <Mail
                  className="mx-auto h-8 w-8 text-green-600 dark:text-green-400"
                  aria-hidden="true"
                />
                <h2 className="mt-3 text-xl font-semibold text-green-900 dark:text-green-100">
                  Check your email
                </h2>
                <p className="text-sm text-green-700 dark:text-green-300">
                  We sent a magic link to{" "}
                  <strong aria-label={`Email address: ${email}`}>{email}</strong>
                  . Click it to sign in.
                </p>
                <div className="flex justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSent(false);
                      setEmail("");
                      setError("");
                    }}
                    className="cursor-pointer rounded-md border border-green-300 bg-white/80 px-3 py-2 text-sm font-medium text-green-800 hover:bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 transition-colors dark:border-green-800 dark:bg-green-900/50 dark:text-green-200 dark:hover:bg-green-900"
                  >
                    Back to sign in
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={loading}
                    aria-label={loading ? "Resending magic link..." : "Resend magic link"}
                    aria-busy={loading}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-green-600 px-3 py-2 text-sm font-medium text-white hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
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
                className="space-y-4 rounded-2xl border border-border/50 bg-card/80 p-8 shadow-xl backdrop-blur-sm"
                aria-label="Sign in form"
              >
                {/* Error message */}
                <div id="email-error" aria-live="assertive" role="alert">
                  {error && (
                    <div className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
                      {error}
                    </div>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="email"
                    className="block text-sm font-medium text-foreground"
                  >
                    Email address{" "}
                    <span aria-label="required" className="text-red-500">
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
                      (error || (emailTouched && !isEmailValid(email))) ? "email-error" : undefined
                    }
                    aria-invalid={emailTouched && !isEmailValid(email)}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (emailTouched) setEmailTouched(false);
                    }}
                    onBlur={() => setEmailTouched(true)}
                    placeholder="you@example.com"
                    className={`mt-2 block w-full rounded-lg border bg-background px-3.5 py-2.5 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-text ${
                      emailTouched && !isEmailValid(email)
                        ? "border-red-500 focus:border-red-500 focus:ring-red-500/20"
                        : "border-input focus:border-primary"
                    }`}
                  />
                  {emailTouched && !isEmailValid(email) && (
                    <p id="email-error" className="mt-1 text-xs text-red-600 dark:text-red-400">
                      Please enter a valid email address.
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  aria-label={
                    loading ? "Sending magic link..." : "Send magic link to email"
                  }
                  aria-busy={loading}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {loading ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      <span>Sending...</span>
                    </>
                  ) : (
                    <>
                      Send magic link
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                </button>

                <p className="text-center text-xs text-muted-foreground">
                  No password needed. We&apos;ll send you a secure magic link.
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
