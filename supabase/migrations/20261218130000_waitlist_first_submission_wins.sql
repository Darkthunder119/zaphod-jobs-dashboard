-- Repeat waitlist submissions are no-ops: the first submission wins.
--
-- The anonymous form cannot verify that a submitter owns the email, so letting
-- a repeat submission refresh a pending row would let anyone rewrite another
-- applicant's name, field or LinkedIn before review. Trade-off: applicants
-- cannot correct their own entry either. The form shows the same generic
-- confirmation in every case, so status is never leaked.

create or replace function public.join_waitlist(
  p_name text,
  p_email text,
  p_field text,
  p_field_other text default null,
  p_current_role text default null,
  p_linkedin_url text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'invalid email';
  end if;
  if btrim(coalesce(p_name, '')) = '' then
    raise exception 'name required';
  end if;
  if p_field is null or p_field not in (
    'engineering', 'data_ai', 'product', 'design', 'marketing', 'sales',
    'finance', 'people', 'operations', 'customer_success', 'legal', 'other'
  ) then
    raise exception 'invalid field';
  end if;
  if p_field = 'other' and btrim(coalesce(p_field_other, '')) = '' then
    raise exception 'field detail required';
  end if;

  insert into public.waitlist
    (name, email, field, field_other, current_title, linkedin_url)
  values (
    btrim(p_name),
    v_email,
    p_field,
    nullif(btrim(coalesce(p_field_other, '')), ''),
    nullif(btrim(coalesce(p_current_role, '')), ''),
    nullif(btrim(coalesce(p_linkedin_url, '')), '')
  )
  on conflict (email) do nothing;
end;
$$;

revoke all on function public.join_waitlist(text, text, text, text, text, text) from public;
grant execute on function public.join_waitlist(text, text, text, text, text, text) to anon, authenticated;
