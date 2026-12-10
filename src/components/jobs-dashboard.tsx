"use client";

import { useState, useMemo } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  type ColumnDef,
  type SortingState,
  type ColumnFiltersState,
} from "@tanstack/react-table";
import { useJobs, type Job } from "@/hooks/use-jobs";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import {
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  LogOut,
  Filter,
  ExternalLink,
  Loader2,
  X,
} from "lucide-react";

const workplaceModeColors: Record<string, string> = {
  remote: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
  hybrid: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200",
  onsite: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200",
};

interface JobsDashboardProps {
  userEmail: string;
}

export function JobsDashboard({ userEmail }: JobsDashboardProps) {
  const { data: jobs = [], isLoading, error } = useJobs();
  const router = useRouter();
  const [sorting, setSorting] = useState<SortingState>([
    { id: "created_at", desc: true },
  ]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [globalFilter, setGlobalFilter] = useState("");

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
  };

  const columns = useMemo<ColumnDef<Job>[]>(
    () => [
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
          if (!mode) return "—";
          return (
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                workplaceModeColors[mode] ||
                "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200"
              }`}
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
        cell: ({ row }) => {
          const date = row.getValue("date_posted") as string;
          return new Date(date).toLocaleDateString();
        },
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
          if (!url) return "—";
          return (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300"
            >
              Link <ExternalLink className="h-3 w-3" />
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
          if (!notes) return "—";
          return (
            <span className="max-w-xs truncate block" title={notes}>
              {notes}
            </span>
          );
        },
      },
      {
        accessorKey: "created_at",
        header: "Added",
        cell: ({ row }) => {
          const date = row.getValue("created_at") as string;
          return new Date(date).toLocaleDateString();
        },
      },
    ],
    []
  );

  const table = useReactTable({
    data: jobs,
    columns,
    state: {
      sorting,
      columnFilters,
      globalFilter,
    },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const activeFilters = columnFilters.filter((f) => {
    if (Array.isArray(f.value)) return f.value.length > 0;
    return f.value !== "" && f.value != null;
  });

  const workplaceModes = ["remote", "hybrid", "onsite"];
  const currentWorkplaceFilter =
    (columnFilters.find((f) => f.id === "workplace_mode")?.value as
      | string[]
      | undefined) || [];

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 dark:text-red-400">Error loading jobs</p>
          <p className="text-sm text-muted-foreground mt-1">
            {error.message}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div>
            <h1 className="text-xl font-bold text-foreground">
              Zaphod Jobs Dashboard
            </h1>
            <p className="text-sm text-muted-foreground">{userEmail}</p>
          </div>
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm font-medium text-foreground shadow-sm hover:bg-accent focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Stats */}
        <div className="mb-6 grid grid-cols-3 gap-4 sm:grid-cols-5">
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-sm font-medium text-muted-foreground">
              Total Jobs
            </p>
            <p className="mt-1 text-2xl font-bold text-foreground">
              {jobs.length}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-sm font-medium text-muted-foreground">Remote</p>
            <p className="mt-1 text-2xl font-bold text-blue-600 dark:text-blue-400">
              {jobs.filter((j) => j.workplace_mode === "remote").length}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-sm font-medium text-muted-foreground">Hybrid</p>
            <p className="mt-1 text-2xl font-bold text-purple-600 dark:text-purple-400">
              {jobs.filter((j) => j.workplace_mode === "hybrid").length}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-sm font-medium text-muted-foreground">Onsite</p>
            <p className="mt-1 text-2xl font-bold text-orange-600 dark:text-orange-400">
              {jobs.filter((j) => j.workplace_mode === "onsite").length}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4">
            <p className="text-sm font-medium text-muted-foreground">
              Showing
            </p>
            <p className="mt-1 text-2xl font-bold text-foreground">
              {table.getRowModel().rows.length}
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="mb-4 space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={globalFilter}
                onChange={(e) => setGlobalFilter(e.target.value)}
                placeholder="Search title, company, location..."
                className="w-full rounded-md border border-input bg-background py-2 pl-10 pr-4 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
              {globalFilter && (
                <button
                  onClick={() => setGlobalFilter("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <div className="flex gap-1">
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
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      currentWorkplaceFilter.includes(mode)
                        ? workplaceModeColors[mode]
                        : "border border-input bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {activeFilters.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">Filters:</span>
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
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Table */}
        <div className="overflow-hidden rounded-lg border border-border shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50">
                {table.getHeaderGroups().map((headerGroup) => (
                  <tr key={headerGroup.id}>
                    {headerGroup.headers.map((header) => (
                      <th
                        key={header.id}
                        className="px-4 py-3 font-semibold text-foreground"
                      >
                        {header.isPlaceholder ? null : (
                          <div
                            className={`flex items-center gap-1 ${
                              header.column.getCanSort()
                                ? "cursor-pointer select-none"
                                : ""
                            }`}
                            onClick={header.column.getToggleSortingHandler()}
                          >
                            {header.column.columnDef.header?.toString()}
                            {header.column.getCanSort() && (
                              <span className="ml-1">
                                {header.column.getIsSorted() === "asc" ? (
                                  <ArrowUp className="h-3 w-3" />
                                ) : header.column.getIsSorted() === "desc" ? (
                                  <ArrowDown className="h-3 w-3" />
                                ) : (
                                  <ArrowUpDown className="h-3 w-3 text-muted-foreground" />
                                )}
                              </span>
                            )}
                          </div>
                        )}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-border bg-card">
                {table.getRowModel().rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={columns.length}
                      className="px-4 py-12 text-center text-muted-foreground"
                    >
                      {jobs.length === 0
                        ? "No jobs found. Add some to your Supabase table!"
                        : "No jobs match your filters."}
                    </td>
                  </tr>
                ) : (
                  table.getRowModel().rows.map((row) => (
                    <tr key={row.id} className="hover:bg-muted/50">
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className="px-4 py-3">
                          {cell.renderValue() as React.ReactNode}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
