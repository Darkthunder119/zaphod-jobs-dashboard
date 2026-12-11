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
 * Shared presentational error banner: the red dismissible alert box used by
 * the auth error notice (login page) and the dismiss-failure notice
 * (dashboard). Keeps the error palette and layout in one place.
 *
 * The compact inline form errors in login/page.tsx intentionally do NOT use
 * this component: they are a different shape (no border, rounded-md, p-3)
 * and their wrapper already carries role="alert".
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
      className={`flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300 ${className}`}
    >
      <span>{children}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className="cursor-pointer rounded-full p-0.5 transition-colors hover:text-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
