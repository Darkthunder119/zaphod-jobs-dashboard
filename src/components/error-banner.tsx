import type { ReactNode } from "react";
import { X } from "lucide-react";

interface ErrorBannerBaseProps {
  children: ReactNode;
  /** Extra classes for the banner root (e.g. `mb-4`). */
  className?: string;
}

/**
 * Discriminated on `onDismiss`: a dismissible banner must also supply
 * `dismissLabel`, so the button can never render without an accessible name.
 */
type ErrorBannerProps = ErrorBannerBaseProps &
  (
    | { onDismiss?: undefined; dismissLabel?: undefined }
    | { onDismiss: () => void; dismissLabel: string }
  );

/**
 * Shared presentational error banner: the stamp-red notice used by
 * the auth error notice (login page) and the dismiss-failure notice
 * (dashboard). A left rule rather than a boxed alert, matching the
 * register's margin-note treatment.
 *
 * The compact inline form errors in login/page.tsx intentionally do NOT use
 * this component: they are a different shape and their wrapper already
 * carries role="alert".
 */
export function ErrorBanner({
  children,
  className = "",
  onDismiss,
  dismissLabel,
}: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className={`flex items-start justify-between gap-3 border-l-2 border-destructive py-2 pl-3 pr-1 text-sm text-destructive ${className}`}
    >
      <span>{children}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className="cursor-pointer rounded-sm p-0.5 text-destructive transition-colors hover:bg-destructive/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
