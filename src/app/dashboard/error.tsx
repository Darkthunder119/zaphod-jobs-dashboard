"use client";

import { useEffect } from "react";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // TODO: Log to monitoring service (e.g. Sentry) in production
    console.error("Dashboard error boundary caught:", error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="rule-double" aria-hidden="true" />
        <h2 className="mt-6 font-serif text-3xl text-foreground">
          Something went wrong
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          We couldn&apos;t load your jobs dashboard. This might be a temporary
          issue.
        </p>
        {process.env.NODE_ENV === "development" && (
          <pre className="mt-4 overflow-auto border-l-2 border-border pl-3 text-left text-xs text-muted-foreground">
            {error.message}
            {error.digest && <div>Digest: {error.digest}</div>}
          </pre>
        )}
        <div className="mt-6 flex gap-4">
          <button
            onClick={reset}
            className="cursor-pointer rounded-sm bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Try again
          </button>
          <a
            href="/login"
            className="inline-flex cursor-pointer items-center rounded-sm px-2 py-2 text-sm text-foreground underline underline-offset-4 transition-colors hover:decoration-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Go to sign in
          </a>
        </div>
        <div className="rule-double mt-8" aria-hidden="true" />
      </div>
    </div>
  );
}
