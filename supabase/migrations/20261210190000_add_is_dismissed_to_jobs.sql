-- Add dismissal flag so the dashboard can hide jobs the user is no longer
-- interested in (e.g. companies they were already rejected by).
-- Already applied to the Zaphod project via the Supabase MCP; kept here for
-- reproducibility. All statements are idempotent.

alter table public.jobs
  add column if not exists is_dismissed boolean not null default false;

comment on column public.jobs.is_dismissed is 'True when the user has dismissed this job (e.g. rejected by that company before). Dismissed jobs are hidden by default in the dashboard.';

-- Lets authenticated users toggle only the dismissal flag, without granting
-- blanket UPDATE rights on the whole table.
create or replace function public.set_job_dismissed(p_job_id bigint, p_dismissed boolean)
returns void
language sql
security definer
set search_path = public
as $$
  update public.jobs
  set is_dismissed = p_dismissed, updated_at = now()
  where id = p_job_id;
$$;

revoke all on function public.set_job_dismissed(bigint, boolean) from public, anon;
grant execute on function public.set_job_dismissed(bigint, boolean) to authenticated;
