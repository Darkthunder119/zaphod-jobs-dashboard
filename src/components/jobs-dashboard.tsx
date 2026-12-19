"use client";

import {
  useState,
  useMemo,
  useRef,
  useEffect,
  useCallback,
} from "react";
import {
  useReactTable,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  type ColumnDef,
  type SortingState,
  type ColumnFiltersState,
  type RowData,
} from "@tanstack/react-table";
import { useJobs, useSetJobApplied, useSetJobDismissed, applyStatusChange, type Job, type StatusKind } from "@/hooks/use-jobs";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { useTheme } from "@/components/theme-provider";
import { ErrorBanner } from "@/components/error-banner";
import {
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  LogOut,
  ExternalLink,
  X,
} from "lucide-react";

const workplaceModeGlyphs: Record<string, string> = {
  remote: "●",
  hybrid: "◐",
  onsite: "○",
};

const workplaceModeLabels: Record<string, string> = {
  remote: "Remote",
  hybrid: "Hybrid",
  onsite: "On-site",
};

const dayFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parses date-only values at local midnight (a bare `new Date("YYYY-MM-DD")`
 * is parsed as UTC and can render the previous day in US timezones).
 */
function parseDate(value: string): Date | null {
  const match = DATE_ONLY_PATTERN.exec(value);
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function DateCell({ value }: { value: string | null }) {
  const date = value ? parseDate(value) : null;
  if (!value || !date) {
    return (
      <span title="Date not available">
        <span aria-hidden="true">—</span>
        <span className="sr-only">Date not available</span>
      </span>
    );
  }
  return (
    <time dateTime={value} className="tabular-nums">
      {dayFormatter.format(date)}
    </time>
  );
}

interface StatusCheckboxProps {
  job: Job;
  kind: StatusKind;
  pending: boolean;
  onToggle: (jobId: number, kind: StatusKind, checked: boolean) => void;
}

function StatusCheckbox({ job, kind, pending, onToggle }: StatusCheckboxProps) {
  const checked = kind === "applied" ? job.is_applied : job.is_dismissed;
  const timestamp = kind === "applied" ? job.applied_at : job.dismissed_at;
  const action = checked
    ? kind === "applied"
      ? "Clear applied"
      : "Restore"
    : kind === "applied"
      ? "Mark applied"
      : "Dismiss";
  const label = `${action}: ${job.title} at ${job.company_name}`;

  return (
    <input
      type="checkbox"
      checked={checked}
      disabled={pending}
      onChange={(e) => onToggle(job.id, kind, e.target.checked)}
      aria-label={label}
      title={
        timestamp
          ? `${kind === "applied" ? "Applied" : "Dismissed"} ${dayFormatter.format(new Date(timestamp))}`
          : undefined
      }
      data-status-checkbox
      data-status-kind={kind}
      data-job-id={job.id}
      className="h-4 w-4 cursor-pointer rounded-sm accent-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-40"
    />
  );
}

/**
 * Which rows the current status filters keep in view. With no filter on, the
 * table shows only untouched jobs; each "only" filter admits its own status,
 * and both together admit either (a job is never both applied and dismissed).
 */
function matchesView(
  job: Pick<Job, "is_applied" | "is_dismissed">,
  appliedOnly: boolean,
  dismissedOnly: boolean
): boolean {
  if (!appliedOnly && !dismissedOnly) {
    return !job.is_applied && !job.is_dismissed;
  }
  if (appliedOnly && dismissedOnly) {
    return job.is_applied || job.is_dismissed;
  }
  return appliedOnly ? job.is_applied : job.is_dismissed;
}

interface EmptyResultsMessageProps {
  jobsCount: number;
  untouchedCount: number;
  appliedCount: number;
  dismissedCount: number;
  appliedOnly: boolean;
  dismissedOnly: boolean;
}

function EmptyResultsMessage({
  jobsCount,
  untouchedCount,
  appliedCount,
  dismissedCount,
  appliedOnly,
  dismissedOnly,
}: EmptyResultsMessageProps) {
  if (jobsCount === 0) {
    return <>Nothing in the register yet. Jobs appear here once they are added.</>;
  }
  if (appliedOnly && dismissedOnly && appliedCount + dismissedCount === 0) {
    return <>Nothing is applied or dismissed yet.</>;
  }
  if (appliedOnly && !dismissedOnly && appliedCount === 0) {
    return (
      <>
        No applied jobs yet. Use the Applied checkbox on a job to track it here.
      </>
    );
  }
  if (dismissedOnly && !appliedOnly && dismissedCount === 0) {
    return (
      <>
        No dismissed jobs yet. Use the Dismissed checkbox on a job to hide it
        here.
      </>
    );
  }
  // Key off the cause, not the filters: with everything handled the table
  // would be empty even with the search/filters cleared. Point only at the
  // filters that actually have rows.
  if (!appliedOnly && !dismissedOnly && untouchedCount === 0) {
    const reviewFilters = [
      appliedCount > 0 ? "Applied only" : null,
      dismissedCount > 0 ? "Dismissed only" : null,
    ].filter((label): label is string => label !== null);
    return (
      <>
        No active jobs.{" "}
        {reviewFilters.length > 0
          ? `Use ${reviewFilters.join(" or ")} to review them.`
          : ""}
      </>
    );
  }
  return (
    <>
      No jobs match your current filters. Try adjusting your search or filter
      criteria.
    </>
  );
}

function useVisibleJobs(jobs: Job[], appliedOnly: boolean, dismissedOnly: boolean) {
  const untouchedJobs = useMemo(
    () => jobs.filter((job) => matchesView(job, false, false)),
    [jobs]
  );
  const visibleJobs = useMemo(
    () => jobs.filter((job) => matchesView(job, appliedOnly, dismissedOnly)),
    [jobs, appliedOnly, dismissedOnly]
  );
  const appliedCount = useMemo(
    () => jobs.filter((j) => j.is_applied).length,
    [jobs]
  );
  const dismissedCount = useMemo(
    () => jobs.filter((j) => j.is_dismissed).length,
    [jobs]
  );
  const counts = useMemo(
    () => ({
      remote: untouchedJobs.filter((j) => j.workplace_mode === "remote").length,
      hybrid: untouchedJobs.filter((j) => j.workplace_mode === "hybrid").length,
      onsite: untouchedJobs.filter((j) => j.workplace_mode === "onsite").length,
    }),
    [untouchedJobs]
  );
  return {
    visibleJobs,
    dismissedCount,
    appliedCount,
    untouchedCount: untouchedJobs.length,
    counts,
  };
}

// Module augmentation so `table.options.meta` is typed without casts.
declare module "@tanstack/react-table" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- must match TableMeta<TData> to merge
  interface TableMeta<TData extends RowData> {
    pendingStatusIds: ReadonlySet<number>;
    onStatusToggle: (jobId: number, kind: StatusKind, checked: boolean) => void;
  }
}

interface JobsDashboardProps {
  userEmail: string;
  isAdmin?: boolean;
}

export function JobsDashboard({ userEmail, isAdmin = false }: JobsDashboardProps) {
  const { data: jobs = [], isLoading, error, refetch } = useJobs();
  const router = useRouter();
  const { isDark, toggleTheme } = useTheme();
  const [sorting, setSorting] = useState<SortingState>([
    { id: "created_at", desc: true },
  ]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [globalFilter, setGlobalFilter] = useState("");
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 25 });
  const [dismissedOnly, setDismissedOnly] = useState(false);
  const [appliedOnly, setAppliedOnly] = useState(false);

  const {
    mutate: setApplied,
    isError: isAppliedError,
    reset: resetAppliedError,
  } = useSetJobApplied();
  const {
    mutate: setDismissed,
    isError: isDismissError,
    reset: resetDismissError,
  } = useSetJobDismissed();
  // Per-job pending set: a single mutation's isPending/variables only track
  // the latest call, so concurrent changes would re-enable each other's
  // checkboxes. State (not a ref) so the checkboxes re-render when it changes.
  const [pendingStatusIds, setPendingStatusIds] = useState<
    ReadonlySet<number>
  >(() => new Set());
  // Set when a status change unmounts a row: which row disappeared, which
  // checkbox column it was, and which row should receive focus afterwards.
  const pendingFocusRef = useRef<{
    jobId: number;
    kind: StatusKind;
    nextJobId: number | null;
  } | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);

  // Default view: only untouched jobs. The toggles switch to status-only views.
  const {
    visibleJobs,
    dismissedCount,
    appliedCount,
    untouchedCount,
    counts,
  } = useVisibleJobs(jobs, appliedOnly, dismissedOnly);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const supabase = useMemo(() => createClient(), []);

  const handleLogout = useCallback(async () => {
    await supabase.auth.signOut();
    router.push("/login");
  }, [supabase, router]);

  const handleStatusToggle = useCallback(
    (jobId: number, kind: StatusKind, checked: boolean) => {
      if (pendingStatusIds.has(jobId)) return;

      // If the change will unmount this row (it no longer matches the current
      // filter), remember which checkbox should get focus once it is gone.
      const job = jobs.find((entry) => entry.id === jobId);
      if (
        job &&
        !matchesView(
          applyStatusChange(job, kind, checked),
          appliedOnly,
          dismissedOnly
        )
      ) {
        const boxes = Array.from(
          document.querySelectorAll<HTMLInputElement>(
            `[data-status-checkbox][data-status-kind="${kind}"]`
          )
        );
        const index = boxes.findIndex(
          (box) => box.dataset.jobId === String(jobId)
        );
        const next = boxes[index + 1];
        pendingFocusRef.current = {
          jobId,
          kind,
          nextJobId: next ? Number(next.dataset.jobId) : null,
        };
      }

      setPendingStatusIds((prev) => new Set(prev).add(jobId));
      const mutate = kind === "applied" ? setApplied : setDismissed;
      mutate(
        { jobId, value: checked },
        {
          onSettled: () =>
            setPendingStatusIds((prev) => {
              const next = new Set(prev);
              next.delete(jobId);
              return next;
            }),
        }
      );
    },
    [setApplied, setDismissed, pendingStatusIds, jobs, appliedOnly, dismissedOnly]
  );

  // No dependency array on purpose: the ref is set during the click, but the
  // row only unmounts on a later render (TanStack Query delivers the optimistic
  // cache update through its scheduler), so re-check after every render until
  // the row is actually gone from the DOM.
  useEffect(() => {
    const pendingFocus = pendingFocusRef.current;
    if (!pendingFocus) return;
    const stillMounted = document.querySelector(
      `[data-status-checkbox][data-status-kind="${pendingFocus.kind}"][data-job-id="${pendingFocus.jobId}"]`
    );
    if (stillMounted) return;
    pendingFocusRef.current = null;
    const target =
      pendingFocus.nextJobId !== null
        ? document.querySelector<HTMLInputElement>(
            `[data-status-checkbox][data-status-kind="${pendingFocus.kind}"][data-job-id="${pendingFocus.nextJobId}"]:not(:disabled)`
          )
        : null;
    (target ?? searchRef.current)?.focus();
  });

  const columns = useMemo<ColumnDef<Job>[]>(() => {
    const statusColumn = (kind: StatusKind, header: string): ColumnDef<Job> => ({
      accessorKey: kind === "applied" ? "is_applied" : "is_dismissed",
      header,
      enableSorting: false,
      enableColumnFilter: false,
      enableGlobalFilter: false,
      cell: ({ row, table }) => {
        return (
          <StatusCheckbox
            job={row.original}
            kind={kind}
            pending={
              table.options.meta?.pendingStatusIds.has(row.original.id) ?? false
            }
            onToggle={table.options.meta?.onStatusToggle ?? handleStatusToggle}
          />
        );
      },
    });

    return [
      statusColumn("dismissed", "Dismissed"),
      statusColumn("applied", "Applied"),
      {
        accessorKey: "title",
        header: "Title",
        cell: ({ row }) => (
          <div
            className={`font-medium ${
              row.original.is_dismissed
                ? "line-through decoration-destructive/60"
                : ""
            }`}
          >
            {row.getValue("title")}
          </div>
        ),
      },
      {
        accessorKey: "company_name",
        header: "Company",
      },
      {
        accessorKey: "location",
        header: "Location",
        cell: ({ row }) => row.getValue("location") || "—",
      },
      {
        accessorKey: "workplace_mode",
        header: "Workplace",
        cell: ({ row }) => {
          const mode = row.getValue("workplace_mode") as string | null;
          if (!mode) return <span aria-label="Workplace mode not specified">—</span>;
          return (
            <span
              className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs"
              aria-label={`Workplace mode: ${workplaceModeLabels[mode] ?? mode}`}
            >
              <span aria-hidden="true" className="text-[9px]">
                {workplaceModeGlyphs[mode] ?? "·"}
              </span>
              {workplaceModeLabels[mode] ?? mode}
            </span>
          );
        },
        filterFn: (row, id, value) => {
          if (!value || (value as string[]).length === 0) return true;
          return (value as string[]).includes(row.getValue(id) as string);
        },
      },
      {
        accessorKey: "date_posted",
        header: "Date Posted",
        cell: ({ row }) => (
          <DateCell value={row.getValue("date_posted") as string | null} />
        ),
      },
      {
        accessorKey: "salary",
        header: "Salary",
        cell: ({ row }) => (
          <span className="tabular-nums">{row.getValue("salary") || "—"}</span>
        ),
      },
      {
        accessorKey: "match_vs_resume",
        header: "Match",
        cell: ({ row }) => (
          <span className="tabular-nums">
            {row.getValue("match_vs_resume") || "—"}
          </span>
        ),
      },
      {
        accessorKey: "apply_url",
        header: "Apply",
        cell: ({ row }) => {
          const url = row.getValue("apply_url") as string | null;
          if (!url) return <span aria-label="No application link">—</span>;
          const company = row.getValue("company_name") as string;
          return (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-sm text-foreground underline underline-offset-4 transition-colors hover:decoration-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              aria-label={`Apply to ${company} (opens in new tab)`}
            >
              <span>Apply</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          );
        },
        enableSorting: false,
        enableColumnFilter: false,
      },
      {
        accessorKey: "notes",
        header: "Notes",
        cell: ({ row }) => {
          const notes = row.getValue("notes") as string | null;
          if (!notes) return <span aria-label="No notes">—</span>;
          return (
            <span
              className="max-w-xs truncate block"
              title={notes}
              aria-label={`Notes: ${notes}`}
            >
              {notes}
            </span>
          );
        },
      },
      {
        accessorKey: "created_at",
        header: "Added",
        cell: ({ row }) => (
          <DateCell value={row.getValue("created_at") as string | null} />
        ),
      },
    ];
  }, [handleStatusToggle]);

  // TanStack Table returns functions that React Compiler cannot memoize
  // safely; the library docs recommend skipping compilation for this hook.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: visibleJobs,
    columns,
    state: {
      sorting,
      columnFilters,
      globalFilter,
      pagination,
    },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onGlobalFilterChange: setGlobalFilter,
    onPaginationChange: setPagination,
    autoResetPageIndex: false,
    meta: {
      pendingStatusIds,
      onStatusToggle: handleStatusToggle,
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  // Keep the page in range when rows shrink (dismissal or filtering):
  // autoResetPageIndex is off, so TanStack won't do it for us.
  // No dependency array: page count depends on filters/sorting too.
  useEffect(() => {
    const lastPage = Math.max(0, table.getPageCount() - 1);
    if (table.getState().pagination.pageIndex > lastPage) {
      table.setPageIndex(lastPage);
    }
  });

  const activeFilters = useMemo(
    () =>
      columnFilters.filter((f) => {
        if (Array.isArray(f.value)) return f.value.length > 0;
        return f.value !== "" && f.value != null;
      }),
    [columnFilters]
  );

  const workplaceModes = ["remote", "hybrid", "onsite"];
  const currentWorkplaceFilter = useMemo(
    () =>
      (columnFilters.find((f) => f.id === "workplace_mode")?.value as
        | string[]
        | undefined) || [],
    [columnFilters]
  );

  if (isLoading) {
    return (
      <div className="min-h-full bg-background" role="status" aria-live="polite" aria-label="Loading jobs data">
        <header className="px-4 pt-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <div className="flex items-end justify-between gap-4">
              <div className="space-y-2">
                <div className="h-8 w-48 animate-pulse bg-muted" />
                <div className="h-3 w-36 animate-pulse bg-muted" />
              </div>
              <div className="h-8 w-24 animate-pulse bg-muted" />
            </div>
            <div className="rule-double mt-4" />
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <div className="mb-6 grid grid-cols-3 gap-px border-y border-border bg-border sm:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="space-y-2 bg-background px-3 py-3 sm:px-4">
                <div className="h-3 w-16 animate-pulse bg-muted" />
                <div className="h-7 w-10 animate-pulse bg-muted" />
              </div>
            ))}
          </div>
          <div className="mb-4 h-8 w-full animate-pulse bg-muted" />
          <div className="border-y border-border">
            <div className="h-9 border-b-2 border-foreground" />
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-11 border-b border-border last:border-b-0" />
            ))}
          </div>
        </main>
      </div>
    );
  }

  if (error) {
    return (
      <div
        className="flex min-h-screen items-center justify-center px-4"
        role="alert"
        aria-live="assertive"
      >
        <div className="w-full max-w-md">
          <div className="rule-double" aria-hidden="true" />
          <h2 className="mt-6 font-serif text-3xl text-foreground">
            Couldn&apos;t load your jobs
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">{error.message}</p>
          <button
            onClick={() => refetch()}
            className="mt-6 cursor-pointer rounded-sm bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Try again
          </button>
          <div className="rule-double mt-8" aria-hidden="true" />
        </div>
      </div>
    );
  }

  const rowCount = table.getRowModel().rows.length;
  const totalJobs = visibleJobs.length;
  const { remote: remoteCount, hybrid: hybridCount, onsite: onsiteCount } = counts;
  const statusFilterLabel =
    appliedOnly && dismissedOnly
      ? "applied or dismissed"
      : appliedOnly
        ? "applied"
        : dismissedOnly
          ? "dismissed"
          : null;

  // Stat strip entries are data-driven so the markup and the glyph code
  // live in one place instead of six near-identical blocks.
  const statCards: {
    label: string;
    value: number;
    valueClassName: string;
    ariaLabel: string;
    glyph?: string;
  }[] = [
    {
      label: "Active jobs",
      value: untouchedCount,
      valueClassName: "text-foreground",
      ariaLabel: `${untouchedCount} active jobs`,
    },
    {
      label: "Remote",
      value: remoteCount,
      valueClassName: "text-foreground",
      ariaLabel: `${remoteCount} remote jobs`,
      glyph: workplaceModeGlyphs.remote,
    },
    {
      label: "Hybrid",
      value: hybridCount,
      valueClassName: "text-foreground",
      ariaLabel: `${hybridCount} hybrid jobs`,
      glyph: workplaceModeGlyphs.hybrid,
    },
    {
      label: "Onsite",
      value: onsiteCount,
      valueClassName: "text-foreground",
      ariaLabel: `${onsiteCount} on-site jobs`,
      glyph: workplaceModeGlyphs.onsite,
    },
    {
      label: "Dismissed",
      value: dismissedCount,
      valueClassName: "text-destructive",
      ariaLabel: `${dismissedCount} dismissed jobs`,
    },
    {
      label: "Applied",
      value: appliedCount,
      valueClassName: "text-foreground",
      ariaLabel: `${appliedCount} applied jobs`,
    },
  ];

  return (
    <div className="min-h-full bg-background">
      <a
        href="#jobs-table"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-4 focus:rounded-sm focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Skip to jobs table
      </a>

      <header className="px-4 pt-6 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="flex items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="font-serif text-3xl leading-none tracking-tight text-foreground sm:text-4xl">
                Zaphod Jobs
              </h1>
              <p
                className="mt-2 truncate text-xs text-muted-foreground"
                aria-label={`Signed in as ${userEmail}`}
              >
                Signed in as {userEmail}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <ThemeToggle isDark={isDark} onToggle={toggleTheme} />
              {isAdmin && (
                <Link
                  href="/admin/waitlist"
                  className="inline-flex items-center rounded-sm px-2 py-1.5 text-sm text-foreground underline-offset-4 transition-colors hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  Waitlist
                </Link>
              )}
              <button
                onClick={handleLogout}
                aria-label="Sign out of your account"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm px-2 py-1.5 text-sm text-foreground underline-offset-4 transition-colors hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign out
              </button>
            </div>
          </div>
          <div className="rule-double mt-4" aria-hidden="true" />
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <dl
          className="mb-6 grid grid-cols-3 gap-px border-y border-border bg-border sm:grid-cols-6"
          role="region"
          aria-label="Job statistics"
        >
          {statCards.map((card) => (
            <div key={card.label} className="bg-background px-3 py-3 sm:px-4">
              <dt className="text-[11px] leading-none text-muted-foreground">
                {card.glyph && (
                  <span aria-hidden="true" className="mr-1.5 text-[9px]">
                    {card.glyph}
                  </span>
                )}
                {card.label}
              </dt>
              <dd
                className={`mt-1.5 font-serif text-2xl leading-none tabular-nums sm:text-3xl ${card.valueClassName}`}
                aria-label={card.ariaLabel}
              >
                {card.value}
              </dd>
            </div>
          ))}
        </dl>

        <div className="mb-4 space-y-3" role="search" aria-label="Job filters">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search
                className="absolute left-0 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                ref={searchRef}
                type="text"
                value={globalFilter}
                onChange={(e) => setGlobalFilter(e.target.value)}
                placeholder="Search title, company, location"
                aria-label="Search jobs by title, company, or location"
                className="w-full cursor-text rounded-sm border-0 border-b border-input bg-transparent py-2 pl-6 pr-16 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
              />
              {globalFilter ? (
                <button
                  onClick={() => setGlobalFilter("")}
                  aria-label="Clear search"
                  className="absolute right-0 top-1/2 -translate-y-1/2 cursor-pointer rounded-sm p-0.5 text-muted-foreground transition-colors hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span className="sr-only">Clear search</span>
                </button>
              ) : (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-0 top-1/2 hidden -translate-y-1/2 text-[11px] text-muted-foreground sm:inline"
                >
                  ⌘K
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <div
                className="flex items-center gap-4"
                role="group"
                aria-label="Filter by workplace mode"
              >
                {workplaceModes.map((mode) => (
                  <button
                    key={mode}
                    onClick={() => {
                      const current = currentWorkplaceFilter;
                      const next = current.includes(mode)
                        ? current.filter((m) => m !== mode)
                        : [...current, mode];
                      setColumnFilters((prev) => {
                        const rest = prev.filter(
                          (f) => f.id !== "workplace_mode"
                        );
                        if (next.length === 0) return rest;
                        return [...rest, { id: "workplace_mode", value: next }];
                      });
                    }}
                    aria-pressed={currentWorkplaceFilter.includes(mode)}
                    aria-label={`Filter by ${workplaceModeLabels[mode]} workplace mode`}
                    className={`cursor-pointer border-b py-1 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
                      currentWorkplaceFilter.includes(mode)
                        ? "border-foreground text-foreground"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {workplaceModeLabels[mode]}
                  </button>
                ))}
              </div>

              <button
                onClick={() => setDismissedOnly((prev) => !prev)}
                aria-pressed={dismissedOnly}
                aria-label={`Dismissed filter (${dismissedCount} dismissed)`}
                className={`cursor-pointer border-b py-1 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
                  dismissedOnly
                    ? "border-foreground text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                Dismissed{appliedOnly && dismissedOnly ? "" : " only"} (
                {dismissedCount})
              </button>

              <button
                onClick={() => setAppliedOnly((prev) => !prev)}
                aria-pressed={appliedOnly}
                aria-label={`Applied filter (${appliedCount} applied)`}
                className={`cursor-pointer border-b py-1 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
                  appliedOnly
                    ? "border-foreground text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                Applied{appliedOnly && dismissedOnly ? "" : " only"} (
                {appliedCount})
              </button>
            </div>
          </div>

          {activeFilters.length > 0 && (
            <div
              className="flex flex-wrap items-center gap-x-4 gap-y-1"
              aria-live="polite"
              aria-label="Active filters"
            >
              <span className="text-[11px] text-muted-foreground">
                Active filters
              </span>
              {activeFilters.map((filter) => (
                <span
                  key={filter.id}
                  className="inline-flex items-center gap-1 text-xs text-foreground"
                >
                  {filter.id === "workplace_mode"
                    ? `Workplace: ${(filter.value as string[])
                        .map((m) => workplaceModeLabels[m] ?? m)
                        .join(", ")}`
                    : `${filter.id}: ${JSON.stringify(filter.value)}`}
                  <button
                    onClick={() =>
                      setColumnFilters((prev) =>
                        prev.filter((f) => f.id !== filter.id)
                      )
                    }
                    aria-label={`Remove ${filter.id} filter`}
                    className="cursor-pointer rounded-sm p-0.5 text-muted-foreground transition-colors hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                    <span className="sr-only">Remove filter</span>
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {(isDismissError || isAppliedError) && (
          <ErrorBanner
            className="mb-4"
            onDismiss={() => {
              resetDismissError();
              resetAppliedError();
            }}
            dismissLabel="Dismiss error"
          >
            Failed to update the job status. Your change was reverted.
          </ErrorBanner>
        )}

        {/* Table */}
        <div
          id="jobs-table"
          className="overflow-hidden"
          role="region"
          aria-label="Jobs table"
          tabIndex={-1}
        >
          <div className="overflow-x-auto">
            <table
              className="w-full text-left text-sm"
              aria-label="List of job postings"
            >
              <caption className="sr-only">
                Job postings table with {rowCount} of {totalJobs} jobs shown.
                Use column headers to sort. Use the search and filter controls above to filter results.
              </caption>
              <thead>
                {table.getHeaderGroups().map((headerGroup) => (
                  <tr
                    key={headerGroup.id}
                    className="border-b-2 border-foreground"
                  >
                    {headerGroup.headers.map((header) => {
                      const canSort = header.column.getCanSort();
                      const sortDirection = header.column.getIsSorted();
                      return (
                        <th
                          key={header.id}
                          scope="col"
                          className="whitespace-nowrap px-3 py-2 font-serif text-sm font-medium text-foreground first:pl-0 last:pr-0"
                          aria-sort={
                            canSort
                              ? sortDirection === "asc"
                                ? "ascending"
                                : sortDirection === "desc"
                                ? "descending"
                                : "none"
                              : undefined
                          }
                        >
                          {header.isPlaceholder ? null : canSort ? (
                            <button
                              onClick={header.column.getToggleSortingHandler()}
                              className="-ml-1 flex cursor-pointer select-none items-center gap-1 rounded-sm px-1 py-0.5 transition-colors hover:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                              aria-label={`Sort by ${header.column.columnDef.header?.toString()}. Current sort: ${
                                sortDirection === "asc"
                                  ? "ascending"
                                  : sortDirection === "desc"
                                  ? "descending"
                                  : "none"
                              }`}
                            >
                              <span>{header.column.columnDef.header?.toString()}</span>
                              <span aria-hidden="true">
                                {sortDirection === "asc" ? (
                                  <ArrowUp className="h-3 w-3" />
                                ) : sortDirection === "desc" ? (
                                  <ArrowDown className="h-3 w-3" />
                                ) : (
                                  <ArrowUpDown className="h-3 w-3 text-muted-foreground" />
                                )}
                              </span>
                            </button>
                          ) : (
                            <span>{header.column.columnDef.header?.toString()}</span>
                          )}
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody>
                {rowCount === 0 ? (
                  <tr className="border-b border-border">
                    <td
                      colSpan={columns.length}
                      className="px-0 py-16 text-center"
                      role="status"
                      aria-live="polite"
                    >
                      <p className="mx-auto max-w-md text-sm text-muted-foreground">
                        <EmptyResultsMessage
                          jobsCount={jobs.length}
                          untouchedCount={untouchedCount}
                          appliedCount={appliedCount}
                          dismissedCount={dismissedCount}
                          appliedOnly={appliedOnly}
                          dismissedOnly={dismissedOnly}
                        />
                      </p>
                    </td>
                  </tr>
                ) : (
                  table.getRowModel().rows.map((row, rowIndex) => {
                    return (
                      <tr
                        key={row.id}
                        className={`border-b border-border last:border-b-0 hover:bg-muted/40 ${
                          row.original.is_dismissed ? "text-muted-foreground" : ""
                        }`}
                        aria-rowindex={
                          rowIndex + 1 + table.getHeaderGroups().length
                        }
                      >
                        {row.getVisibleCells().map((cell) => (
                          <td
                            key={cell.id}
                            className="px-3 py-3 align-middle first:pl-0 last:pr-0"
                          >
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        ))}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mt-4 flex flex-col items-start justify-between gap-3 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <div className="flex items-center gap-3 tabular-nums">
            <span>
              Page {table.getState().pagination.pageIndex + 1} of{" "}
              {table.getPageCount()}
            </span>
            <span className="hidden sm:inline">
              {table.getFilteredRowModel().rows.length} jobs
            </span>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={() => table.setPageIndex(0)}
              disabled={!table.getCanPreviousPage()}
              aria-label="First page"
              className="cursor-pointer underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-40 disabled:no-underline focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              First
            </button>
            <button
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              aria-label="Previous page"
              className="cursor-pointer underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-40 disabled:no-underline focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Prev
            </button>
            <button
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              aria-label="Next page"
              className="cursor-pointer underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-40 disabled:no-underline focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Next
            </button>
            <button
              onClick={() => table.setPageIndex(table.getPageCount() - 1)}
              disabled={!table.getCanNextPage()}
              aria-label="Last page"
              className="cursor-pointer underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-40 disabled:no-underline focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Last
            </button>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="page-size">Show</label>
            <select
              id="page-size"
              value={table.getState().pagination.pageSize}
              onChange={(e) => table.setPageSize(Number(e.target.value))}
              aria-label="Rows per page"
              className="cursor-pointer border-0 border-b border-input bg-transparent py-0.5 text-xs text-foreground focus:border-foreground focus:outline-none"
            >
              {[10, 25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          Showing {rowCount} of {totalJobs} jobs
          {statusFilterLabel
            ? ` filtered to ${statusFilterLabel} jobs.`
            : ` excluding ${appliedCount} applied and ${dismissedCount} dismissed jobs.`}
          {globalFilter && ` filtered by search term "${globalFilter}"`}
          {currentWorkplaceFilter.length > 0 &&
            ` filtered by workplace modes: ${currentWorkplaceFilter.join(", ")}`}
        </div>
      </main>
    </div>
  );
}
