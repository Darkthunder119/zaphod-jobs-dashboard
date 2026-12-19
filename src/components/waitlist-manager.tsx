"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Copy, Download, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { type Database } from "@/lib/supabase/database.types";
import { WAITLIST_FIELDS, WAITLIST_STATUS_LABELS, waitlistFieldLabel, type WaitlistStatus } from "@/lib/waitlist-fields";
import { ErrorBanner } from "@/components/error-banner";

type WaitlistEntry = Database["public"]["Tables"]["waitlist"]["Row"];
type StatusFilter = "all" | WaitlistStatus;
type AdminStatus = "pending" | "approved" | "rejected";

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

/** Lowercased, protocol/www/trailing-slash stripped form for duplicate spotting. */
function normalizeLinkedin(url: string | null): string | null {
  if (!url) return null;
  const normalized = url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "");
  return normalized || null;
}

function csvCell(value: unknown): string {
  let text = value == null ? "" : String(value);
  // Spreadsheet formula injection: a cell starting with = + - @ (or a tab or
  // carriage return) runs as a formula when opened in Excel/Sheets.
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

export function WaitlistManager({
  entries,
  accountEmails,
}: {
  entries: WaitlistEntry[];
  accountEmails: string[];
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [fieldFilter, setFieldFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const accountEmailSet = useMemo(
    () => new Set(accountEmails.map((email) => email.toLowerCase())),
    [accountEmails]
  );

  // Advisory duplicate detection: same normalized LinkedIn under different
  // rows. Nothing is blocked; every row in a matching group gets the badge.
  const duplicateGroups = useMemo(() => {
    const groups = new Map<string, WaitlistEntry[]>();
    for (const entry of entries) {
      const key = normalizeLinkedin(entry.linkedin_url);
      if (!key) continue;
      const group = groups.get(key) ?? [];
      group.push(entry);
      groups.set(key, group);
    }
    return groups;
  }, [entries]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (statusFilter !== "all" && entry.status !== statusFilter) return false;
      if (fieldFilter !== "all" && entry.field !== fieldFilter) return false;
      if (!term) return true;
      return [
        entry.name,
        entry.email,
        entry.current_title,
        entry.linkedin_url,
        waitlistFieldLabel(entry.field),
      ]
        .filter((value): value is string => Boolean(value))
        .some((value) => value.toLowerCase().includes(term));
    });
  }, [entries, search, fieldFilter, statusFilter]);

  const approvedEmails = useMemo(
    () =>
      entries
        .filter((entry) => entry.status === "approved")
        .map((entry) => entry.email),
    [entries]
  );

  async function updateStatus(entry: WaitlistEntry, status: AdminStatus) {
    setBusyId(entry.id);
    setError("");
    const supabase = createClient();
    const { error } = await supabase.rpc("set_waitlist_status", {
      p_waitlist_id: entry.id,
      p_status: status,
    });
    setBusyId(null);
    if (error) {
      setError("Couldn't update that entry. Try again.");
      return;
    }
    router.refresh();
  }

  async function copyApprovedEmails() {
    try {
      await navigator.clipboard.writeText(approvedEmails.join(", "));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Couldn't copy to the clipboard.");
    }
  }

  function exportCsv() {
    const header = [
      "name",
      "email",
      "field",
      "field_other",
      "current_title",
      "linkedin_url",
      "status",
      "created_at",
    ];
    const rows = entries.map((entry) =>
      [
        entry.name,
        entry.email,
        entry.field,
        entry.field_other,
        entry.current_title,
        entry.linkedin_url,
        entry.status,
        entry.created_at,
      ]
        .map(csvCell)
        .join(",")
    );
    const csv = [header.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `waitlist-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const actionLinkClass =
    "cursor-pointer text-xs underline underline-offset-4 transition-colors hover:decoration-2 disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div className="min-h-full bg-background">
      <header className="px-4 pt-6 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="font-serif text-3xl leading-none tracking-tight text-foreground sm:text-4xl">
                Waitlist
              </h1>
              <p className="mt-2 text-xs text-muted-foreground">
                {entries.length} request{entries.length === 1 ? "" : "s"} ·{" "}
                {approvedEmails.length} approved, awaiting invite
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={copyApprovedEmails}
                disabled={approvedEmails.length === 0}
                className="inline-flex cursor-pointer items-center gap-1.5 text-sm text-foreground underline-offset-4 transition-colors hover:underline disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {copied ? "Copied" : "Copy approved emails"}
              </button>
              <button
                type="button"
                onClick={exportCsv}
                disabled={entries.length === 0}
                className="inline-flex cursor-pointer items-center gap-1.5 text-sm text-foreground underline-offset-4 transition-colors hover:underline disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export CSV
              </button>
              <Link
                href="/dashboard"
                className="text-sm text-foreground underline underline-offset-4 hover:decoration-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Back to jobs
              </Link>
            </div>
          </div>
          <div className="rule-double mt-4" aria-hidden="true" />
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {error && (
          <ErrorBanner
            className="mb-4"
            onDismiss={() => setError("")}
            dismissLabel="Dismiss error"
          >
            {error}
          </ErrorBanner>
        )}

        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="absolute left-0 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, role, LinkedIn"
              aria-label="Search waitlist entries"
              className="w-full cursor-text rounded-sm border-0 border-b border-input bg-transparent py-2 pl-6 pr-4 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label className="flex items-center gap-2 text-muted-foreground">
              Field
              <select
                value={fieldFilter}
                onChange={(e) => setFieldFilter(e.target.value)}
                aria-label="Filter by field"
                className="cursor-pointer border-0 border-b border-input bg-transparent py-0.5 text-xs text-foreground focus:border-foreground focus:outline-none"
              >
                <option value="all">All</option>
                {WAITLIST_FIELDS.map((field) => (
                  <option key={field.value} value={field.value}>
                    {field.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 text-muted-foreground">
              Status
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                aria-label="Filter by status"
                className="cursor-pointer border-0 border-b border-input bg-transparent py-0.5 text-xs text-foreground focus:border-foreground focus:outline-none"
              >
                <option value="all">All</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="joined">Joined</option>
                <option value="rejected">Rejected</option>
              </select>
            </label>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">
              Waitlist requests with vetting details and approve/reject actions.
            </caption>
            <thead>
              <tr className="border-b-2 border-foreground">
                {["Name", "Email", "Field", "Current role", "LinkedIn", "Submitted", "Status", "Actions"].map(
                  (heading) => (
                    <th
                      key={heading}
                      scope="col"
                      className="whitespace-nowrap px-3 py-2 font-serif text-sm font-medium text-foreground first:pl-0 last:pr-0"
                    >
                      {heading}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr className="border-b border-border">
                  <td colSpan={8} className="px-0 py-16 text-center text-sm text-muted-foreground">
                    {entries.length === 0
                      ? "No one has joined the waitlist yet."
                      : "No entries match your filters."}
                  </td>
                </tr>
              ) : (
                filtered.map((entry) => {
                  const key = normalizeLinkedin(entry.linkedin_url);
                  const duplicates = key
                    ? (duplicateGroups.get(key) ?? []).filter(
                        (other) => other.id !== entry.id
                      )
                    : [];
                  return (
                    <tr
                      key={entry.id}
                      className="border-b border-border align-top last:border-b-0 hover:bg-muted/40"
                    >
                      <td className="px-3 py-3 first:pl-0">
                        <span className="font-medium text-foreground">
                          {entry.name}
                        </span>
                        {duplicates.length > 0 && (
                          <span
                            title={`Same LinkedIn as ${duplicates
                              .map((other) => other.email)
                              .join(", ")}`}
                            className="ml-2 inline-block whitespace-nowrap border border-destructive/50 px-1 py-0.5 text-[10px] uppercase tracking-wide text-destructive"
                          >
                            Possible duplicate
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <a
                          href={`mailto:${entry.email}`}
                          className="text-foreground underline underline-offset-4 hover:decoration-2"
                        >
                          {entry.email}
                        </a>
                        <span className="block text-[11px] text-muted-foreground">
                          {accountEmailSet.has(entry.email.toLowerCase())
                            ? "Account exists"
                            : "No account yet"}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        {waitlistFieldLabel(entry.field)}
                        {entry.field === "other" && entry.field_other && (
                          <span className="block text-xs text-muted-foreground">
                            {entry.field_other}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3">{entry.current_title || "—"}</td>
                      <td className="px-3 py-3">
                        {entry.linkedin_url ? (
                          <a
                            href={entry.linkedin_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-foreground underline underline-offset-4 hover:decoration-2"
                          >
                            Profile
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                        {dateFormatter.format(new Date(entry.created_at))}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`whitespace-nowrap ${
                            entry.status === "approved" || entry.status === "joined"
                              ? "text-foreground"
                              : entry.status === "rejected"
                                ? "text-destructive"
                                : "text-muted-foreground"
                          }`}
                        >
                          {WAITLIST_STATUS_LABELS[entry.status as WaitlistStatus] ?? entry.status}
                        </span>
                      </td>
                      <td className="px-3 py-3 last:pr-0">
                        {busyId === entry.id ? (
                          <span className="text-xs text-muted-foreground">
                            Updating…
                          </span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                            {entry.status !== "approved" && entry.status !== "joined" && (
                              <button
                                type="button"
                                onClick={() => updateStatus(entry, "approved")}
                                className={actionLinkClass}
                              >
                                Approve
                              </button>
                            )}
                            {entry.status !== "rejected" && (
                              <button
                                type="button"
                                onClick={() => updateStatus(entry, "rejected")}
                                className={`${actionLinkClass} text-destructive`}
                              >
                                Reject
                              </button>
                            )}
                            {entry.status !== "pending" && (
                              <button
                                type="button"
                                onClick={() => updateStatus(entry, "pending")}
                                className={actionLinkClass}
                              >
                                Reopen
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
