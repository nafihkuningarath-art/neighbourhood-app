-- 022: Sahai (the PJ Care chat helper) – simple per-person hourly limit so nobody can run up the AI bill.
-- Safe to run more than once. Run it in the Supabase SQL editor BEFORE deploying the Sahai code.

create table if not exists private.sahai_usage (
  id bigint generated always as identity primary key,
  usage_key text not null,
  at timestamptz not null default now()
);
create index if not exists sahai_usage_key_at on private.sahai_usage (usage_key, at desc);
alter table private.sahai_usage enable row level security;

-- Returns true and records the use if this person is under the limit, false if they must wait.
create or replace function public.sys_sahai_allow(p_key text, p_max int, p_mins int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
begin
  if p_key is null or length(p_key) < 3 or p_max < 1 or p_mins < 1 then
    return false;
  end if;
  -- tidy old rows now and then
  if random() < 0.02 then
    delete from private.sahai_usage where at < now() - interval '2 days';
  end if;
  select count(*) into n from private.sahai_usage
   where usage_key = p_key and at > now() - make_interval(mins => p_mins);
  if n >= p_max then
    return false;
  end if;
  insert into private.sahai_usage (usage_key) values (p_key);
  return true;
end;
$$;

revoke all on function public.sys_sahai_allow(text, int, int) from public, anon, authenticated;
grant execute on function public.sys_sahai_allow(text, int, int) to service_role;
