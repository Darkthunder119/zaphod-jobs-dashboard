"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { X } from "lucide-react";

/**
 * Surfaces the failure case of the magic-link flow: the auth callback route
 * redirects to /login?error=auth when the code is missing, expired, or
 * already used. Without this banner the user lands back on a clean form with
 * no explanation.
 *
 * Must be rendered inside a <Suspense> boundary (see login/page.tsx) so
 * /login can remain statically prerendered despite useSearchParams.
 */
export function AuthErrorNotice() {
  const searchParams = useSearchParams();
  const [dismissed, setDismissed] = useState(false);

  if (searchParams.get("error") !== "auth" || dismissed) return null;

  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
    >
      <span>
        That sign-in link is invalid or has expired. Please request a new magic
        link below.
      </span>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss sign-in error"
        className="cursor-pointer rounded-full p-0.5 transition-colors hover:text-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}