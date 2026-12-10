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
      <div className="max-w-md space-y-6 text-center">
        <h2 className="text-2xl font-bold text-foreground">
          {isConfigError ? "Configuration error" : "Something went wrong"}
        </h2>
        <p className="text-muted-foreground">
          {isConfigError
            ? "The app is missing required Supabase environment variables. Check your deployment settings."
            : "We couldn't load the login page. This might be a temporary issue."}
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
        </div>
      </div>
    </div>
  );
}
