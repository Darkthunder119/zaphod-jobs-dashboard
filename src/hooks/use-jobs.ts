"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { type Database } from "@/lib/supabase/database.types";

export type Job = Database["public"]["Tables"]["jobs"]["Row"];

/**
 * NOTE: This query relies on Row-Level Security (RLS) on the 'jobs'
 * table to ensure users only see their own rows. If RLS is disabled,
 * all rows will be returned. Verify your Supabase RLS policy.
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
