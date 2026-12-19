"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { type Database } from "@/lib/supabase/database.types";

type JobRow = Database["public"]["Tables"]["jobs"]["Row"];

/**
 * A job plus the signed-in user's own applied/dismissed state. The global
 * `is_dismissed` column on `jobs` is legacy (kept dormant until a follow-up
 * migration drops it) and is overridden here by the per-user value.
 */
export type Job = JobRow & {
  is_applied: boolean;
  is_dismissed: boolean;
  applied_at: string | null;
  dismissed_at: string | null;
};

export type StatusKind = "applied" | "dismissed";

/**
 * Optimistic patch for a status toggle, shared by the mutation below and the
 * dashboard's focus prediction so the two can't drift. Applied and dismissed
 * are mutually exclusive, so setting one clears the other.
 */
export function applyStatusChange(
  job: Job,
  kind: StatusKind,
  value: boolean,
  now: string = new Date().toISOString()
): Job {
  if (kind === "applied") {
    return {
      ...job,
      is_applied: value,
      applied_at: value ? job.applied_at ?? now : null,
      is_dismissed: value ? false : job.is_dismissed,
      dismissed_at: value ? null : job.dismissed_at,
    };
  }
  return {
    ...job,
    is_dismissed: value,
    dismissed_at: value ? job.dismissed_at ?? now : null,
    is_applied: value ? false : job.is_applied,
    applied_at: value ? null : job.applied_at,
  };
}

/**
 * Reads are gated by RLS: `jobs` is readable only by approved users, and
 * `user_job_status` returns only the caller's own rows, so no per-user filter
 * is needed here.
 */
async function fetchJobs(): Promise<Job[]> {
  const supabase = createClient();
  const [jobsResult, statusResult] = await Promise.all([
    supabase.from("jobs").select("*").order("created_at", { ascending: false }),
    supabase.from("user_job_status").select("*"),
  ]);

  if (jobsResult.error) throw new Error(jobsResult.error.message);
  if (statusResult.error) throw new Error(statusResult.error.message);

  const statusByJob = new Map(
    (statusResult.data ?? []).map((status) => [status.job_id, status])
  );

  return (jobsResult.data ?? []).map((job) => {
    const status = statusByJob.get(job.id);
    return {
      ...job,
      is_applied: status?.is_applied ?? false,
      is_dismissed: status?.is_dismissed ?? false,
      applied_at: status?.applied_at ?? null,
      dismissed_at: status?.dismissed_at ?? null,
    };
  });
}

export function useJobs() {
  return useQuery<Job[], Error>({
    queryKey: ["jobs"],
    queryFn: fetchJobs,
  });
}

export interface SetJobStatusVariables {
  jobId: number;
  value: boolean;
}

async function setJobApplied({ jobId, value }: SetJobStatusVariables): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("set_job_applied", {
    p_job_id: jobId,
    p_applied: value,
  });

  if (error) throw new Error(error.message);
}

async function setJobDismissed({ jobId, value }: SetJobStatusVariables): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("set_job_dismissed", {
    p_job_id: jobId,
    p_dismissed: value,
  });

  if (error) throw new Error(error.message);
}

/**
 * Shared optimistic mutation for the applied/dismissed checkboxes. The RPCs
 * enforce mutual exclusion server-side; the optimistic patch mirrors that by
 * clearing the other flag locally so the UI never shows both checked.
 */
function useSetJobStatus(kind: "applied" | "dismissed") {
  const queryClient = useQueryClient();

  return useMutation<
    void,
    Error,
    SetJobStatusVariables,
    { previous: Job | undefined }
  >({
    mutationFn: kind === "applied" ? setJobApplied : setJobDismissed,
    onMutate: async ({ jobId, value }) => {
      await queryClient.cancelQueries({ queryKey: ["jobs"] });

      const previous = queryClient
        .getQueryData<Job[]>(["jobs"])
        ?.find((job) => job.id === jobId);

      queryClient.setQueryData<Job[]>(["jobs"], (old) =>
        old?.map((job) =>
          job.id === jobId ? applyStatusChange(job, kind, value) : job
        )
      );

      return { previous };
    },
    onError: (error, { jobId }, context) => {
      // Roll back only this job: other status changes may still be in flight,
      // and restoring a whole-list snapshot would clobber their optimistic
      // state.
      const previous = context?.previous;
      if (previous) {
        queryClient.setQueryData<Job[]>(["jobs"], (old) =>
          old?.map((job) => (job.id === jobId ? previous : job))
        );
      }
      console.error(`Failed to update job ${kind} state:`, error);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["jobs"] });
    },
  });
}

export function useSetJobApplied() {
  return useSetJobStatus("applied");
}

export function useSetJobDismissed() {
  return useSetJobStatus("dismissed");
}
