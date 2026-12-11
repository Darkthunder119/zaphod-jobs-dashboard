"use client";

import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  type ColumnDef,
  type SortingState,
  type ColumnFiltersState,
  type RowData,
} from "@tanstack/react-table";
import { useJobs, useSetJobDismissed, type Job } from "@/hooks/use-jobs";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { useTheme } from "@/components/theme-provider";
import {
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  LogOut,
  Filter,
  ExternalLink,
  X,
  Eye,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

const workplaceModeColors: Record<string, string> = {
  remote: "bg-blue-500/15 text-blue-700 dark:bg-blue-400/20 dark:text-blue-300",
  hybrid: "bg-purple-500/15 text-purple-700 dark:bg-purple-400/20 dark:text-purple-300",
  onsite: "bg-orange-500/15 text-orange-700 dark:bg-orange-400/20 dark:text-orange-300",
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
  return <time dateTime={value}>{dayFormatter.format(date)}</time>;
}

interface DismissCheckboxProps {
  job: Job;
  pending: boolean;
  onToggle: (jobId: number, dismissed: boolean) => void;
}

function DismissCheckbox({ job, pending, onToggle }: DismissCheckboxProps) {
  const label = `${job.is_dismissed ? "Restore" : "Dismiss"} ${job.title} at ${job.company_name}`;
  return (
    <input
      type="checkbox"
      checked={job.is_dismissed}
      disabled={pending}
      onChange={(e) => onToggle(job.id, e.target.checked)}
      aria-label={label}
      data-dismiss-checkbox
      data-job-id={job.id}
      className="h-4 w-4 cursor-pointer rounded accent-zinc-900 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-40 dark:accent-zinc-100"
    />
  );
}

interface EmptyResultsMessageProps {
  jobsCount: number;
  activeCount: number;
  showDismissed: boolean;
}

function EmptyResultsMessage({
  jobsCount,
  activeCount,
  showDismissed,
}: EmptyResultsMessageProps) {
  if (jobsCount === 0) {
    return <>Your job list is empty. Add your first job to get started!</>;
  }
  // Key off the cause, not the filters: with everything dismissed the table
  // would be empty even with the search/filters cleared.
  if (!showDismissed && activeCount === 0) {
    return (
      <>
        No active jobs — everything is dismissed. Turn on &quot;Show
        dismissed&quot; to review or restore them.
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

function useVisibleJobs(jobs: Job[], showDismissed: boolean) {
  const activeJobs = useMemo(() => jobs.filter((j) => !j.is_dismissed), [jobs]);
  const visibleJobs = useMemo(
    () => (showDismissed ? jobs : activeJobs),
    [jobs, activeJobs, showDismissed]
  );
  const counts = useMemo(
    () => ({
      remote: activeJobs.filter((j) => j.workplace_mode === "remote").length,
      hybrid: activeJobs.filter((j) => j.workplace_mode === "hybrid").length,
      onsite: activeJobs.filter((j) => j.workplace_mode === "onsite").length,
    }),
    [activeJobs]
  );
  return {
    activeJobs,
    visibleJobs,
    dismissedCount: jobs.length - activeJobs.length,
    counts,
  };
}

// Module augmentation so `table.options.meta` is typed without casts.
declare module "@tanstack/react-table" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- must match TableMeta<TData> to merge
  interface TableMeta<TData extends RowData> {
    pendingDismissIds: ReadonlySet<number>;
    onDismissToggle: (jobId: number, dismissed: boolean) => void;
  }
}

interface JobsDashboardProps {
  userEmail: string;
}

export function JobsDashboard({ userEmail }: JobsDashboardProps) {
  const { data: jobs = [], isLoading, error, refetch } = useJobs();
  const router = useRouter();
  const { isDark, toggleTheme } = useTheme();
  const [sorting, setSorting] = useState<SortingState>([
    { id: "created_at", desc: true },
  ]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [globalFilter, setGlobalFilter] = useState("");
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 25 });
  const [showDismissed, setShowDismissed] = useState(false);

  const {
    mutate: dismissJob,
    isError: isDismissError,
    reset: resetDismissError,
  } = useSetJobDismissed();
  // Per-job pending set: a single mutation's isPending/variables only track
  // the latest call, so concurrent dismissals would re-enable each other's
  // checkboxes. State (not a ref) so the checkboxes re-render when it changes.
  const [pendingDismissIds, setPendingDismissIds] = useState<
    ReadonlySet<number>
  >(() => new Set());
  // Set when a dismissal unmounts a row: which row disappeared, and which
  // row's checkbox should receive focus afterwards.
  const pendingFocusRef = useRef<{
    dismissedJobId: number;
    nextJobId: number | null;
  } | null>(null);

  const statsRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // Dismissed jobs are hidden unless "Show dismissed" is on.
  const { activeJobs, visibleJobs, dismissedCount, counts } = useVisibleJobs(
    jobs,
    showDismissed
  );

  const containerRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      gsap.fromTo(
        statsRef.current?.children || [],
        { y: 20, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.5,
          stagger: 0.08,
          ease: "power2.out",
          delay: 0.2,
        }
      );

      gsap.fromTo(
        tableRef.current,
        { y: 30, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.7,
          ease: "power2.out",
          delay: 0.5,
        }
      );
    },
    { scope: containerRef }
  );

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

  const handleDismissToggle = useCallback(
    (jobId: number, dismissed: boolean) => {
      if (pendingDismissIds.has(jobId)) return;
      // If this dismissal will unmount the row, remember which row should get
      // focus once it is gone (by job id, since DOM order shifts).
      if (dismissed && !showDismissed) {
        const boxes = Array.from(
          document.querySelectorAll<HTMLInputElement>("[data-dismiss-checkbox]")
        );
        const index = boxes.findIndex(
          (box) => box.dataset.jobId === String(jobId)
        );
        const next = boxes[index + 1];
        pendingFocusRef.current = {
          dismissedJobId: jobId,
          nextJobId: next ? Number(next.dataset.jobId) : null,
        };
      }
      setPendingDismissIds((prev) => new Set(prev).add(jobId));
      dismissJob(
        { jobId, dismissed },
        {
          onSettled: () =>
            setPendingDismissIds((prev) => {
              const next = new Set(prev);
              next.delete(jobId);
              return next;
            }),
        }
      );
    },
    [dismissJob, pendingDismissIds, showDismissed]
  );

  // No dependency array on purpose: the ref is set during the click, but the
  // row only unmounts on a later render (TanStack Query delivers the optimistic
  // cache update through its scheduler), so re-check after every render until
  // the dismissed row is actually gone from the DOM.
  useEffect(() => {
    const pendingFocus = pendingFocusRef.current;
    if (!pendingFocus) return;
    const dismissedStillMounted = document.querySelector(
      `[data-dismiss-checkbox][data-job-id="${pendingFocus.dismissedJobId}"]`
    );
    if (dismissedStillMounted) return;
    pendingFocusRef.current = null;
    const target =
      pendingFocus.nextJobId !== null
        ? document.querySelector<HTMLInputElement>(
            `[data-dismiss-checkbox][data-job-id="${pendingFocus.nextJobId}"]:not(:disabled)`
          )
        : null;
    (target ?? searchRef.current)?.focus();
  });

  const columns = useMemo<ColumnDef<Job>[]>(
    () => [
      {
        accessorKey: "is_dismissed",
        header: "Dismissed",
        enableSorting: false,
        enableColumnFilter: false,
        enableGlobalFilter: false,
        cell: ({ row, table }) => {
          return (
            <DismissCheckbox
              job={row.original}
              pending={
                table.options.meta?.pendingDismissIds.has(row.original.id) ??
                false
              }
              onToggle={table.options.meta?.onDismissToggle ?? handleDismissToggle}
            />
          );
        },
      },
      {
        accessorKey: "title",
        header: "Title",
        cell: ({ row }) => (
          <div className="font-medium">{row.getValue("title")}</div>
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
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                workplaceModeColors[mode] ||
                "bg-gray-500/15 text-gray-700 dark:bg-gray-400/20 dark:text-gray-300"
              }`}
              aria-label={`Workplace mode: ${workplaceModeLabels[mode] || mode}`}
            >
              {mode}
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
        cell: ({ row }) => row.getValue("salary") || "—",
      },
      {
        accessorKey: "match_vs_resume",
        header: "Match",
        cell: ({ row }) => row.getValue("match_vs_resume") || "—",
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
              className="inline-flex cursor-pointer items-center gap-1 text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 rounded px-1 transition-colors"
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
    ],
    [handleDismissToggle]
  );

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
      pendingDismissIds,
      onDismissToggle: handleDismissToggle,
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
        <header className="border-b border-border bg-card">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
            <div className="space-y-2">
              <div className="h-6 w-48 animate-pulse rounded-md bg-muted" />
              <div className="h-4 w-32 animate-pulse rounded-md bg-muted" />
            </div>
            <div className="flex gap-2">
              <div className="h-9 w-9 animate-pulse rounded-full bg-muted" />
              <div className="h-9 w-24 animate-pulse rounded-md bg-muted" />
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
          {/* Stats skeleton */}
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="rounded-lg border border-border bg-card p-4 shadow-sm space-y-2">
                <div className="h-4 w-20 animate-pulse rounded-md bg-muted" />
                <div className="h-8 w-12 animate-pulse rounded-md bg-muted" />
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="h-10 flex-1 animate-pulse rounded-lg bg-muted" />
            <div className="h-8 w-48 animate-pulse rounded-full bg-muted" />
          </div>
          <div className="rounded-lg border border-border shadow-sm">
            <div className="h-10 bg-muted/50" />
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-12 border-t border-border bg-card" />
            ))}
          </div>
        </main>
      </div>
    );
  }

  if (error) {
    return (
      <div
        className="flex min-h-screen items-center justify-center"
        role="alert"
        aria-live="assertive"
      >
        <div className="text-center space-y-4">
          <p className="text-red-600 dark:text-red-400">Error loading jobs</p>
          <p className="text-sm text-muted-foreground">
            {error.message}
          </p>
          <button
            onClick={() => refetch()}
            className="cursor-pointer rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:ring-offset-2 transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const rowCount = table.getRowModel().rows.length;
  const totalJobs = visibleJobs.length;
  const { remote: remoteCount, hybrid: hybridCount, onsite: onsiteCount } = counts;

  return (
    <div ref={containerRef} className="min-h-full bg-background">
      <a
        href="#jobs-table"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-4 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Skip to jobs table
      </a>

      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div>
            <h1 className="text-xl font-bold text-foreground">
              Zaphod Jobs Dashboard
            </h1>
            <p className="text-sm text-muted-foreground" aria-label={`Signed in as ${userEmail}`}>
              {userEmail}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle isDark={isDark} onToggle={toggleTheme} />
            <button
              onClick={handleLogout}
              aria-label="Sign out of your account"
              className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm font-medium text-foreground shadow-sm hover:bg-accent focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 transition-colors"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div
          ref={statsRef}
          className="mb-6 grid grid-cols-3 gap-4 sm:grid-cols-6"
          role="region"
          aria-label="Job statistics"
        >
          <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
            <p className="text-sm font-medium text-muted-foreground">
              Active Jobs
            </p>
            <p
              className="mt-1 text-2xl font-bold text-foreground"
              aria-label={`${activeJobs.length} active jobs`}
            >
              {activeJobs.length}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
            <p className="text-sm font-medium text-muted-foreground">Remote</p>
            <p
              className="mt-1 text-2xl font-bold text-blue-600 dark:text-blue-400"
              aria-label={`${remoteCount} remote jobs`}
            >
              {remoteCount}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
            <p className="text-sm font-medium text-muted-foreground">Hybrid</p>
            <p
              className="mt-1 text-2xl font-bold text-purple-600 dark:text-purple-400"
              aria-label={`${hybridCount} hybrid jobs`}
            >
              {hybridCount}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
            <p className="text-sm font-medium text-muted-foreground">Onsite</p>
            <p
              className="mt-1 text-2xl font-bold text-orange-600 dark:text-orange-400"
              aria-label={`${onsiteCount} on-site jobs`}
            >
              {onsiteCount}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
            <p className="text-sm font-medium text-muted-foreground">Dismissed</p>
            <p
              className="mt-1 text-2xl font-bold text-muted-foreground"
              aria-label={`${dismissedCount} dismissed jobs`}
            >
              {dismissedCount}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
            <p className="text-sm font-medium text-muted-foreground">
              Showing
            </p>
            <p
              className="mt-1 text-2xl font-bold text-foreground"
              aria-label={`Showing ${rowCount} of ${totalJobs} jobs`}
            >
              {rowCount}
            </p>
          </div>
        </div>

        <div className="mb-4 space-y-3" role="search" aria-label="Job filters">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input
                ref={searchRef}
                type="text"
                value={globalFilter}
                onChange={(e) => setGlobalFilter(e.target.value)}
                placeholder="Search title, company, location..."
                aria-label="Search jobs by title, company, or location"
                className="w-full rounded-lg border border-input bg-background py-2.5 pl-10 pr-24 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-text"
              />
              <kbd className="pointer-events-none absolute right-10 top-1/2 hidden -translate-y-1/2 items-center gap-1 rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground sm:inline-flex">
                <span className="text-xs">⌘</span>K
              </kbd>
              {globalFilter && (
                <button
                  onClick={() => setGlobalFilter("")}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 rounded-full p-0.5 transition-colors"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span className="sr-only">Clear search</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <div
                className="flex gap-1"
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
                    className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 ${
                      currentWorkplaceFilter.includes(mode)
                        ? workplaceModeColors[mode]
                        : "border border-input bg-background text-muted-foreground hover:text-foreground hover:bg-accent"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>

              <button
                onClick={() => setShowDismissed((prev) => !prev)}
                aria-pressed={showDismissed}
                aria-label={`Show dismissed jobs (${dismissedCount} dismissed)`}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 ${
                  showDismissed
                    ? "bg-secondary text-secondary-foreground"
                    : "border border-input bg-background text-muted-foreground hover:text-foreground hover:bg-accent"
                }`}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                Show dismissed ({dismissedCount})
                {showDismissed ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {activeFilters.length > 0 && (
            <div
              className="flex flex-wrap items-center gap-2"
              aria-live="polite"
              aria-label="Active filters"
            >
              <span className="text-xs text-muted-foreground">Active filters:</span>
              {activeFilters.map((filter) => (
                <span
                  key={filter.id}
                  className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs text-secondary-foreground"
                >
                  {filter.id}: {JSON.stringify(filter.value)}
                  <button
                    onClick={() =>
                      setColumnFilters((prev) =>
                        prev.filter((f) => f.id !== filter.id)
                      )
                    }
                    aria-label={`Remove ${filter.id} filter`}
                    className="cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 rounded-full p-0.5 transition-colors"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                    <span className="sr-only">Remove filter</span>
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {isDismissError && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
          >
            <span>
              Failed to update the dismissed state. Your change was reverted.
            </span>
            <button
              onClick={() => resetDismissError()}
              className="cursor-pointer rounded-full p-0.5 transition-colors hover:text-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              <span className="sr-only">Dismiss error</span>
            </button>
          </div>
        )}

        {/* Table */}
        <div
          id="jobs-table"
          ref={tableRef}
          className="overflow-hidden rounded-lg border border-border shadow-sm"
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
              <thead className="bg-muted/50">
                {table.getHeaderGroups().map((headerGroup) => (
                  <tr key={headerGroup.id}>
                    {headerGroup.headers.map((header) => {
                      const canSort = header.column.getCanSort();
                      const sortDirection = header.column.getIsSorted();
                      return (
                        <th
                          key={header.id}
                          scope="col"
                          className="px-4 py-3 font-semibold text-foreground"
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
                              className="flex cursor-pointer items-center gap-1 select-none focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 rounded px-1 -ml-1 transition-colors"
                              aria-label={`Sort by ${header.column.columnDef.header?.toString()}. Current sort: ${
                                sortDirection === "asc"
                                  ? "ascending"
                                  : sortDirection === "desc"
                                  ? "descending"
                                  : "none"
                              }`}
                            >
                              <span>{header.column.columnDef.header?.toString()}</span>
                              <span className="ml-1" aria-hidden="true">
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
              <tbody className="divide-y divide-border bg-card">
                {rowCount === 0 ? (
                  <tr>
                    <td
                      colSpan={columns.length}
                      className="px-4 py-12 text-center text-muted-foreground"
                      role="status"
                      aria-live="polite"
                    >
                      <EmptyResultsMessage
                        jobsCount={jobs.length}
                        activeCount={activeJobs.length}
                        showDismissed={showDismissed}
                      />
                    </td>
                  </tr>
                ) : (
                  table.getRowModel().rows.map((row, rowIndex) => {
                    return (
                      <tr
                        key={row.id}
                        className={`transition-colors hover:bg-muted/50 ${
                          row.original.is_dismissed ? "opacity-60" : ""
                        }`}
                        aria-rowindex={
                          rowIndex + 1 + table.getHeaderGroups().length
                        }
                      >
                        {row.getVisibleCells().map((cell) => (
                          <td key={cell.id} className="px-4 py-3">
                            {cell.renderValue() as React.ReactNode}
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

        <div className="mt-4 flex flex-col items-center justify-between gap-3 sm:flex-row">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span>
              Page {table.getState().pagination.pageIndex + 1} of{" "}
              {table.getPageCount()}
            </span>
            <span className="hidden sm:inline">|</span>
            <span className="hidden sm:inline">
              {table.getFilteredRowModel().rows.length} total
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => table.setPageIndex(0)}
              disabled={!table.getCanPreviousPage()}
              aria-label="First page"
              className="cursor-pointer rounded-md border border-input bg-background px-3 py-1.5 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1"
            >
              {"<<"}
            </button>
            <button
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              aria-label="Previous page"
              className="cursor-pointer rounded-md border border-input bg-background px-3 py-1.5 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1"
            >
              {"<"}
            </button>
            <button
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              aria-label="Next page"
              className="cursor-pointer rounded-md border border-input bg-background px-3 py-1.5 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1"
            >
              {">"}
            </button>
            <button
              onClick={() => table.setPageIndex(table.getPageCount() - 1)}
              disabled={!table.getCanNextPage()}
              aria-label="Last page"
              className="cursor-pointer rounded-md border border-input bg-background px-3 py-1.5 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1"
            >
              {">>"}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="page-size" className="text-sm text-muted-foreground">Show</label>
            <select
              id="page-size"
              value={table.getState().pagination.pageSize}
              onChange={(e) => table.setPageSize(Number(e.target.value))}
              aria-label="Rows per page"
              className="cursor-pointer rounded-md border border-input bg-background px-2 py-1.5 text-sm text-foreground shadow-sm focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1"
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
          {showDismissed
            ? " including dismissed jobs."
            : ` excluding ${dismissedCount} dismissed jobs.`}
          {globalFilter && ` filtered by search term "${globalFilter}"`}
          {currentWorkplaceFilter.length > 0 &&
            ` filtered by workplace modes: ${currentWorkplaceFilter.join(", ")}`}
        </div>
      </main>
    </div>
  );
}
