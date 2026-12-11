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
      <div className="max-w-md space-y-6 text-center">
        <h2 className="text-2xl font-bold text-foreground">
          Something went wrong
        </h2>
        <p className="text-muted-foreground">
          We couldn&apos;t load your jobs dashboard. This might be a temporary
          issue.
        </p>
        {process.env.NODE_ENV === "development" && (
          <pre className="overflow-auto rounded-md bg-muted p-4 text-left text-xs text-muted-foreground">
            {error.message}
            {error.digest && <div>Digest: {error.digest}</div>}
          </pre>
        )}
        <div className="flex justify-center gap-3">
          <button
            onClick={reset}
            className="cursor-pointer rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow transition-colors hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:ring-offset-2"
          >
            Try again
          </button>
          <a
            href="/login"
            className="inline-flex cursor-pointer items-center rounded-lg border border-input bg-background px-4 py-2 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-accent focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
          >
            Go to sign in
          </a>
        </div>
      </div>
    </div>
  );
}
