-- Per-user applied/dismissed state for jobs.
--
-- Replaces the global jobs.is_dismissed flag: the old flag is copied into each
-- existing user's status rows below and then left dormant (the column stays
-- until a follow-up migration drops it).
--
-- Applied and dismissed are mutually exclusive: the check constraint enforces
-- it, and the RPCs clear the other flag in the same statement.

create table if not exists public.user_job_status (
  user_id uuid not null references auth.users (id) on delete cascade,
  job_id bigint not null references public.jobs (id) on delete cascade,
  is_applied boolean not null default false,
  is_dismissed boolean not null default false,
  applied_at timestamptz,
  dismissed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, job_id),
  constraint user_job_status_not_both check (not (is_applied and is_dismissed))
);

alter table public.user_job_status enable row level security;

drop policy if exists "Users read their own job status" on public.user_job_status;
create policy "Users read their own job status"
  on public.user_job_status for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "Users insert their own job status" on public.user_job_status;
create policy "Users insert their own job status"
  on public.user_job_status for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Users update their own job status" on public.user_job_status;
create policy "Users update their own job status"
  on public.user_job_status for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Users delete their own job status" on public.user_job_status;
create policy "Users delete their own job status"
  on public.user_job_status for delete to authenticated
  using (user_id = auth.uid());

-- Toggle applied. Setting applied clears dismissed (mutual exclusion).
-- `strict` makes a null argument a no-op instead of violating not-null.
create or replace function public.set_job_applied(p_job_id bigint, p_applied boolean)
returns void
language sql
strict
security invoker
set search_path = public
as $$
  insert into public.user_job_status as ujs (user_id, job_id, is_applied, applied_at)
  values (auth.uid(), p_job_id, p_applied, case when p_applied then now() end)
  on conflict (user_id, job_id) do update
  set is_applied = excluded.is_applied,
      applied_at = case
        when excluded.is_applied then coalesce(ujs.applied_at, now())
        else null
      end,
      is_dismissed = case when excluded.is_applied then false else ujs.is_dismissed end,
      dismissed_at = case when excluded.is_applied then null else ujs.dismissed_at end,
      updated_at = now();
$$;

-- Toggle dismissed. Setting dismissed clears applied (mutual exclusion).
create or replace function public.set_job_dismissed(p_job_id bigint, p_dismissed boolean)
returns void
language sql
strict
security invoker
set search_path = public
as $$
  insert into public.user_job_status as ujs (user_id, job_id, is_dismissed, dismissed_at)
  values (auth.uid(), p_job_id, p_dismissed, case when p_dismissed then now() end)
  on conflict (user_id, job_id) do update
  set is_dismissed = excluded.is_dismissed,
      dismissed_at = case
        when excluded.is_dismissed then coalesce(ujs.dismissed_at, now())
        else null
      end,
      is_applied = case when excluded.is_dismissed then false else ujs.is_applied end,
      applied_at = case when excluded.is_dismissed then null else ujs.applied_at end,
      updated_at = now();
$$;

revoke all on function public.set_job_applied(bigint, boolean) from public, anon;
grant execute on function public.set_job_applied(bigint, boolean) to authenticated;

-- Already granted in 20261210190000, but re-stated because the function body
-- and security mode are replaced here.
revoke all on function public.set_job_dismissed(bigint, boolean) from public, anon;
grant execute on function public.set_job_dismissed(bigint, boolean) to authenticated;

-- Carry the old global dismissals into every existing user's own rows.
insert into public.user_job_status (user_id, job_id, is_dismissed, dismissed_at)
select u.id, j.id, true, coalesce(j.updated_at, now())
from public.jobs j
cross join auth.users u
where j.is_dismissed
on conflict (user_id, job_id) do nothing;
