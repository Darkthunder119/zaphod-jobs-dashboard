"use client";

import { useEffect } from "react";

export default function LoginError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Login error boundary caught:", error);
  }, [error]);

  const isConfigError = error.message.includes("Missing Supabase");

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="rule-double" aria-hidden="true" />
        <h2 className="mt-6 font-serif text-3xl text-foreground">
          {isConfigError ? "Configuration error" : "Something went wrong"}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {isConfigError
            ? "The app is missing required Supabase environment variables. Check your deployment settings."
            : "We couldn't load the login page. This might be a temporary issue."}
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
        </div>
        <div className="rule-double mt-8" aria-hidden="true" />
      </div>
    </div>
  );
}
