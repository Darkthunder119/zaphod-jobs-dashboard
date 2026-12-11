"use client";

import { useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { ErrorBanner } from "@/components/error-banner";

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
  const router = useRouter();
  const searchParams = useSearchParams();
  const errorParam = searchParams.get("error");
  const [dismissed, setDismissed] = useState(false);

  // Re-arm the banner whenever the error param changes: the replace() below
  // (so a reload does not resurrect a dismissed error) and a fresh
  // ?error=auth from another failed link. Adjusting state during render when
  // a prop changes is the React-recommended alternative to a sync effect.
  const [prevErrorParam, setPrevErrorParam] = useState(errorParam);
  if (errorParam !== prevErrorParam) {
    setPrevErrorParam(errorParam);
    setDismissed(false);
  }

  if (errorParam !== "auth" || dismissed) return null;

  return (
    <ErrorBanner
      onDismiss={() => {
        setDismissed(true);
        // Keep the URL honest: dismissal used to be state-only, so a reload
        // re-showed the banner. Strip only `error` from a copy of the current
        // params (instead of replacing the whole path) so any other params —
        // present today or added later — survive the navigation.
        const params = new URLSearchParams(searchParams.toString());
        params.delete("error");
        const query = params.toString();
        router.replace(query ? `/login?${query}` : "/login", {
          scroll: false,
        });
      }}
      dismissLabel="Dismiss sign-in error"
    >
      That sign-in link is invalid or has expired. Please request a new magic
      link below.
    </ErrorBanner>
  );
}
