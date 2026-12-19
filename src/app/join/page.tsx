"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ThemeToggle } from "@/components/theme-toggle";
import { useTheme } from "@/components/theme-provider";
import { WAITLIST_FIELDS } from "@/lib/waitlist-fields";

function isEmailValid(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

const inputClass =
  "mt-2 w-full cursor-text rounded-sm border-0 border-b border-input bg-transparent px-0 py-2 text-base text-foreground placeholder:text-muted-foreground/70 focus:border-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background";

const labelClass = "block text-xs font-medium text-muted-foreground";

export default function JoinPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [field, setField] = useState("");
  const [fieldOther, setFieldOther] = useState("");
  const [currentTitle, setCurrentTitle] = useState("");
  const [linkedin, setLinkedin] = useState("");
  // Honeypot: hidden from people, tempting to bots.
  const [website, setWebsite] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  const { isDark, toggleTheme } = useTheme();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!name.trim()) {
      setError("Please enter your name.");
      return;
    }
    if (!isEmailValid(email)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!field) {
      setError("Please choose your field.");
      return;
    }
    if (field === "other" && !fieldOther.trim()) {
      setError("Tell us your field when you pick Other.");
      return;
    }

    // Honeypot filled: pretend it worked and drop the submission.
    if (website.trim()) {
      setSubmitted(true);
      return;
    }

    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.rpc("join_waitlist", {
      p_name: name.trim(),
      p_email: email.trim(),
      p_field: field,
      p_field_other: field === "other" ? fieldOther.trim() : "",
      p_current_role: currentTitle.trim(),
      p_linkedin_url: linkedin.trim(),
    });
    setLoading(false);

    if (error) {
      setError("Something went wrong. Please try again.");
    } else {
      setSubmitted(true);
    }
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
            Join the waitlist
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Access is reviewed by hand. Tell us a little about yourself and
            we&apos;ll reach out if there&apos;s a fit.
          </p>

          {submitted ? (
            <div
              role="status"
              aria-live="polite"
              className="mt-10 space-y-4 border-y border-border py-8"
            >
              <h2 className="font-serif text-2xl text-foreground">
                You&apos;re on the list
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                We review every request by hand. If there&apos;s a fit,
                you&apos;ll get an email from us inviting you in.
              </p>
              <p className="text-sm">
                <Link
                  href="/login"
                  className="underline underline-offset-4 hover:decoration-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Already approved? Sign in
                </Link>
              </p>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              aria-label="Waitlist signup form"
              className="mt-10 space-y-6"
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

              {/* Honeypot */}
              <div
                aria-hidden="true"
                className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden"
              >
                <label htmlFor="website">Website</label>
                <input
                  id="website"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="name" className={labelClass}>
                  Name{" "}
                  <span aria-label="required" className="text-destructive">
                    *
                  </span>
                </label>
                <input
                  id="name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  aria-required="true"
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ada Lovelace"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="email" className={labelClass}>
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
                  maxLength={320}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="field" className={labelClass}>
                  Field{" "}
                  <span aria-label="required" className="text-destructive">
                    *
                  </span>
                </label>
                <select
                  id="field"
                  name="field"
                  required
                  aria-required="true"
                  value={field}
                  onChange={(e) => setField(e.target.value)}
                  className={`${inputClass} cursor-pointer`}
                >
                  <option value="">Choose a field</option>
                  {WAITLIST_FIELDS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              {field === "other" && (
                <div>
                  <label htmlFor="field-other" className={labelClass}>
                    Which field?{" "}
                    <span aria-label="required" className="text-destructive">
                      *
                    </span>
                  </label>
                  <input
                    id="field-other"
                    name="field-other"
                    type="text"
                    required
                    maxLength={120}
                    value={fieldOther}
                    onChange={(e) => setFieldOther(e.target.value)}
                    placeholder="e.g. Hospitality"
                    className={inputClass}
                  />
                </div>
              )}

              <div>
                <label htmlFor="current-title" className={labelClass}>
                  Current role{" "}
                  <span className="font-normal text-muted-foreground/70">
                    (optional)
                  </span>
                </label>
                <input
                  id="current-title"
                  name="current-title"
                  type="text"
                  autoComplete="organization-title"
                  maxLength={160}
                  value={currentTitle}
                  onChange={(e) => setCurrentTitle(e.target.value)}
                  placeholder="e.g. Backend engineer at Acme"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="linkedin" className={labelClass}>
                  LinkedIn or portfolio{" "}
                  <span className="font-normal text-muted-foreground/70">
                    (optional)
                  </span>
                </label>
                <input
                  id="linkedin"
                  name="linkedin"
                  type="text"
                  inputMode="url"
                  maxLength={500}
                  value={linkedin}
                  onChange={(e) => setLinkedin(e.target.value)}
                  placeholder="https://linkedin.com/in/you"
                  className={inputClass}
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                aria-busy={loading}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-sm bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Submitting…</span>
                  </>
                ) : (
                  <span>Request access</span>
                )}
              </button>

              <p className="text-xs text-muted-foreground">
                Already approved?{" "}
                <Link
                  href="/login"
                  className="underline underline-offset-4 hover:decoration-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Sign in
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
