"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { type Database } from "@/lib/supabase/database.types";

export type Job = Database["public"]["Tables"]["jobs"]["Row"];

/**
 * Reads are gated by Row-Level Security (RLS) on the 'jobs' table: the
 * "Allow authenticated reads" policy only lets signed-in users select rows.
 * Any per-user scoping must live in that policy (or in a user_id column),
 * not in this query. If RLS is disabled, all rows will be returned.
 */
async function fetchJobs(): Promise<Job[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("jobs")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return data || [];
}

export function useJobs() {
  return useQuery<Job[], Error>({
    queryKey: ["jobs"],
    queryFn: fetchJobs,
  });
}

export interface SetJobDismissedVariables {
  jobId: number;
  dismissed: boolean;
}

async function setJobDismissed({ jobId, dismissed }: SetJobDismissedVariables): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("set_job_dismissed", {
    p_job_id: jobId,
    p_dismissed: dismissed,
  });

  if (error) throw new Error(error.message);
}

/**
 * Toggles `is_dismissed` for a job via the `set_job_dismissed` RPC.
 * Optimistically updates the cached jobs list so the row appears/disappears
 * immediately, and rolls back if the request fails.
 */
export function useSetJobDismissed() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, SetJobDismissedVariables, { previousJobs: Job[] | undefined }>({
    mutationFn: setJobDismissed,
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: ["jobs"] });

      const previousJobs = queryClient.getQueryData<Job[]>(["jobs"]);

      queryClient.setQueryData<Job[]>(["jobs"], (old) =>
        old?.map((job) =>
          job.id === variables.jobId ? { ...job, is_dismissed: variables.dismissed } : job
        )
      );

      return { previousJobs };
    },
    onError: (error, variables, context) => {
      // Roll back only this job: other dismissals may still be in flight, and
      // restoring a whole-list snapshot would clobber their optimistic state.
      const previous = context?.previousJobs?.find((job) => job.id === variables.jobId);
      if (previous) {
        queryClient.setQueryData<Job[]>(["jobs"], (old) =>
          old?.map((job) =>
            job.id === variables.jobId
              ? { ...job, is_dismissed: previous.is_dismissed }
              : job
          )
        );
      }
      console.error("Failed to update job dismissal:", error);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["jobs"] });
    },
  });
}
